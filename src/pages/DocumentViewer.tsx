import { useState, useEffect, useCallback } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { User, CreditCard, QrCode, MoreVertical, CheckCircle, AlertTriangle, Loader2 } from "lucide-react";

interface DocData {
  id: string;
  cpf: string;
  full_name: string;
  front_image_url: string;
  back_image_url: string;
  qr_code_image_url: string;
  original_pdf_url?: string;
  expires_at: string;
  updated_at: string;
  document_type?: "rg" | "cnh";
}

interface CropSettings {
  front_x: number; front_y: number; front_width: number; front_height: number;
  back_x: number; back_y: number; back_width: number; back_height: number;
  qr_x: number; qr_y: number; qr_width: number; qr_height: number;
}

type Tab = "front" | "back" | "qrcode";

// Cache for processed images (versioned by document + crop settings)
const imageCache: Record<string, Record<Tab, string>> = {};

const getCropSignature = (crop: CropSettings | null) => {
  if (!crop) return "no-crop";
  return [
    crop.front_x, crop.front_y, crop.front_width, crop.front_height,
    crop.back_x, crop.back_y, crop.back_width, crop.back_height,
    crop.qr_x, crop.qr_y, crop.qr_width, crop.qr_height,
  ].join("_");
};

const buildCropCacheKey = (doc: DocData, crop: CropSettings | null) => {
  const pdfSignature = doc.original_pdf_url || "no-pdf";
  return `rg_images_${doc.id}_${doc.updated_at}_${getCropSignature(crop)}_${pdfSignature}`;
};

const clearDocumentImageCaches = (docId: string) => {
  // Clear memory cache
  Object.keys(imageCache).forEach((key) => {
    if (key.startsWith(`rg_images_${docId}_`)) delete imageCache[key];
  });

  // Clear localStorage cache
  for (let i = localStorage.length - 1; i >= 0; i--) {
    const key = localStorage.key(i);
    if (key?.startsWith(`rg_images_${docId}_`)) {
      localStorage.removeItem(key);
    }
  }
};

const DocumentViewer = () => {
  const [doc, setDoc] = useState<DocData | null>(null);
  const [searchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState<Tab>(() => {
    const aba = searchParams.get("aba");
    return aba === "back" || aba === "qrcode" ? aba : "front";
  });
  const [isExpired, setIsExpired] = useState(false);
  const [processedImages, setProcessedImages] = useState<Record<Tab, string> | null>(null);
  const [processing, setProcessing] = useState(false);
  const navigate = useNavigate();

  const processPdfCrops = useCallback(async (pdfUrl: string, cropSettings: CropSettings, cacheKey: string) => {
    // Check memory cache first
    if (imageCache[cacheKey]) {
      setProcessedImages(imageCache[cacheKey]);
      return;
    }

    setProcessing(true);
    try {
      // Load pdf.js dynamically
      const pdfjsLib = await loadPdfJs();
      
      // Fetch the PDF
      const response = await fetch(pdfUrl);
      const arrayBuffer = await response.arrayBuffer();
      const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
      const page = await pdf.getPage(1);
      const viewport = page.getViewport({ scale: 3 }); // High quality
      
      // Render full page
      const fullCanvas = document.createElement("canvas");
      fullCanvas.width = viewport.width;
      fullCanvas.height = viewport.height;
      const ctx = fullCanvas.getContext("2d")!;
      await page.render({ canvasContext: ctx, viewport }).promise;

      // Crop regions and rotate 90° left
      const regions: { key: Tab; prefix: string }[] = [
        { key: "front", prefix: "front" },
        { key: "back", prefix: "back" },
        { key: "qrcode", prefix: "qr" },
      ];

      const results: Record<string, string> = {};

      for (const { key, prefix } of regions) {
        const cx = ((cropSettings as any)[`${prefix}_x`] / 100) * fullCanvas.width;
        const cy = ((cropSettings as any)[`${prefix}_y`] / 100) * fullCanvas.height;
        const cw = ((cropSettings as any)[`${prefix}_width`] / 100) * fullCanvas.width;
        const ch = ((cropSettings as any)[`${prefix}_height`] / 100) * fullCanvas.height;

        // Extract the crop region
        const cropCanvas = document.createElement("canvas");
        cropCanvas.width = cw;
        cropCanvas.height = ch;
        const cropCtx = cropCanvas.getContext("2d")!;
        cropCtx.drawImage(fullCanvas, cx, cy, cw, ch, 0, 0, cw, ch);

        // Rotate 90° right (clockwise)
        const rotatedCanvas = document.createElement("canvas");
        rotatedCanvas.width = ch; // swap dimensions
        rotatedCanvas.height = cw;
        const rotCtx = rotatedCanvas.getContext("2d")!;
        rotCtx.translate(ch, 0);
        rotCtx.rotate(Math.PI / 2);
        rotCtx.drawImage(cropCanvas, 0, 0);

        results[key] = rotatedCanvas.toDataURL("image/png");
      }

      const processed = results as Record<Tab, string>;
      imageCache[cacheKey] = processed;
      
      // Also cache in localStorage for persistence
      try {
        localStorage.setItem(cacheKey, JSON.stringify(processed));
      } catch {
        // localStorage might be full, ignore
      }
      
      setProcessedImages(processed);
    } catch (err) {
      console.error("PDF processing failed:", err);
    } finally {
      setProcessing(false);
    }
  }, []);

  useEffect(() => {
    const session = localStorage.getItem("rg_session");
    if (!session) { navigate("/"); return; }
    if (localStorage.getItem("rg_face_token")) { navigate("/reconhecimento-facial", { replace: true }); return; }
    try {
      const parsed: DocData = JSON.parse(session);
      const expired = new Date(parsed.expires_at) <= new Date();
      setIsExpired(expired);
      setDoc(parsed);

      if (!expired) {
        const cropSettingsStr = localStorage.getItem("rg_crop_settings");
        let cropSettings: CropSettings | null = null;

        if (cropSettingsStr) {
          try {
            cropSettings = JSON.parse(cropSettingsStr) as CropSettings;
          } catch {
            console.error("Failed to parse crop settings");
          }
        }

        const cacheKey = buildCropCacheKey(parsed, cropSettings);

        // Try memory/localStorage cache with versioned key
        if (imageCache[cacheKey]) {
          setProcessedImages(imageCache[cacheKey]);
          return;
        }

        const cachedImages = localStorage.getItem(cacheKey);
        if (cachedImages) {
          try {
            const imgs = JSON.parse(cachedImages);
            setProcessedImages(imgs);
            imageCache[cacheKey] = imgs;
            return;
          } catch {}
        }

        // If has individual image URLs (pre-processed), use them directly
        if (parsed.front_image_url && parsed.back_image_url && parsed.qr_code_image_url) {
          setProcessedImages({
            front: parsed.front_image_url,
            back: parsed.back_image_url,
            qrcode: parsed.qr_code_image_url,
          });
          return;
        }

        // If has PDF URL, process it with latest crop settings
        if (parsed.original_pdf_url && cropSettings) {
          processPdfCrops(parsed.original_pdf_url, cropSettings, cacheKey);
        }
      }
    } catch { navigate("/"); }
  }, [navigate, processPdfCrops]);

  if (!doc) return null;

  const updatedDate = new Date(doc.updated_at).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });
  const updatedTime = new Date(doc.updated_at).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  const expiresDate = new Date(doc.expires_at).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });

  const now = new Date();
  const expiresAt = new Date(doc.expires_at);
  const daysRemaining = Math.ceil((expiresAt.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));

  const tabLabels: Record<Tab, string> = { front: "Frente", back: "Verso", qrcode: "QR Code" };

  const getImageUrl = (): string | null => {
    if (processedImages) return processedImages[activeTab] || null;
    return null;
  };

  const handleLogout = () => {
    const docId = doc?.id;
    localStorage.removeItem("rg_session");
    localStorage.removeItem("rg_crop_settings");
    localStorage.removeItem("rg_needs_processing");
    if (docId) clearDocumentImageCaches(docId);
    navigate("/");
  };

  if (isExpired) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center px-6">
        <div className="bg-card rounded-xl shadow-lg border border-border p-8 max-w-md w-full text-center">
          <div className="w-16 h-16 rounded-full bg-destructive/10 flex items-center justify-center mx-auto mb-4">
            <AlertTriangle className="w-8 h-8 text-destructive" />
          </div>
          <h1 className="text-xl font-bold text-foreground mb-2">RG Digital Expirado</h1>
          <p className="text-muted-foreground mb-2">
            Seu RG Digital expirou em <strong className="text-foreground">{expiresDate}</strong>.
          </p>
          <p className="text-muted-foreground mb-6">
            Entre em contato com o vendedor para renovação do documento.
          </p>
          <div className="bg-destructive/5 border border-destructive/20 rounded-lg p-4 mb-6">
            <p className="text-sm text-destructive font-medium">
              ⚠️ Documento expirado — não é mais válido para uso.
            </p>
          </div>
          <button onClick={handleLogout} className="govbr-btn w-full">
            Voltar ao Início
          </button>
        </div>
      </div>
    );
  }

  const imageUrl = getImageUrl();
  const isCnh = doc.document_type === "cnh";
  const docTitle = isCnh ? "CNH Náutica" : "RG Digital";

  return (
    <div className="min-h-screen bg-card flex flex-col">
      <div className="flex items-center justify-between px-4 py-3">
        <button onClick={() => navigate("/carteira")} className="text-primary font-medium text-sm">Fechar</button>
        <h1 className="font-semibold text-foreground">{docTitle} — {tabLabels[activeTab]}</h1>
        <button className="text-foreground"><MoreVertical className="w-5 h-5" /></button>
      </div>
      <div className="govbr-status-bar" />
      <div className="flex items-center justify-center gap-2 py-3">
        <CheckCircle className="w-5 h-5 text-accent" />
        <span className="text-sm text-muted-foreground">Atualizado em {updatedDate} às {updatedTime}</span>
      </div>

      {daysRemaining <= 15 && daysRemaining > 0 && (
        <div className="mx-4 mb-2 bg-secondary/10 border border-secondary/30 rounded-lg p-3 flex items-center gap-2">
          <AlertTriangle className="w-5 h-5 text-secondary shrink-0" />
          <span className="text-sm text-foreground">
            Seu RG Digital expira em <strong>{daysRemaining} dia{daysRemaining !== 1 ? "s" : ""}</strong>. Entre em contato com o vendedor para renovação.
          </span>
        </div>
      )}

      <div className="flex-1 flex items-center justify-center px-4 py-4 animate-fade-in">
        <div className="w-full max-w-sm">
          {processing ? (
            <div className="flex flex-col items-center justify-center gap-3 py-16">
              <Loader2 className="w-8 h-8 animate-spin text-primary" />
              <p className="text-sm text-muted-foreground">Processando documento...</p>
            </div>
          ) : imageUrl ? (
            <img
              src={imageUrl}
              alt={`RG Digital - ${tabLabels[activeTab]}`}
              className="w-full rounded-xl shadow-2xl block"
              style={{ maxHeight: "65vh", objectFit: "contain", display: "block", background: "transparent" }}
            />
          ) : (
            <div className="flex flex-col items-center justify-center gap-3 py-16">
              <p className="text-sm text-muted-foreground">Documento não disponível</p>
            </div>
          )}
        </div>
      </div>
      <div className="border-t border-border bg-card">
        <div className="flex items-center justify-around py-3">
          {([
            { tab: "front" as Tab, icon: User, label: "Frente" },
            { tab: "back" as Tab, icon: CreditCard, label: "Verso" },
            { tab: "qrcode" as Tab, icon: QrCode, label: "QR Code" },
          ]).map(({ tab, icon: Icon, label }) => (
            <button key={tab} onClick={() => setActiveTab(tab)}
              className={`flex flex-col items-center gap-1 px-6 py-1 transition-colors ${activeTab === tab ? "govbr-tab-active" : "govbr-tab-inactive"}`}>
              <Icon className="w-6 h-6" />
              <span className="text-xs font-medium">{label}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

// Dynamic pdf.js loader (same as CropOverlayEditor)
let pdfJsPromise: Promise<any> | null = null;

function loadPdfJs(): Promise<any> {
  if (pdfJsPromise) return pdfJsPromise;
  pdfJsPromise = new Promise((resolve, reject) => {
    if ((window as any).pdfjsLib) {
      resolve((window as any).pdfjsLib);
      return;
    }
    const script = document.createElement("script");
    script.src = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js";
    script.onload = () => {
      const lib = (window as any).pdfjsLib;
      if (lib) {
        lib.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
        resolve(lib);
      } else {
        reject(new Error("pdf.js failed to load"));
      }
    };
    script.onerror = () => reject(new Error("Failed to load pdf.js CDN"));
    document.head.appendChild(script);
  });
  return pdfJsPromise;
}

export default DocumentViewer;
