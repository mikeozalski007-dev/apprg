import { useState, useEffect, useCallback, useRef } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { AlertTriangle, ChevronLeft, ChevronRight, Loader2, MoreVertical, Share2, X, ZoomIn, ZoomOut } from "lucide-react";
import { downloadBlob } from "@/lib/download";
import govbrLogo from "@/assets/govbr-logo.png";
import BottomNav from "@/components/BottomNav";
import { logout, storeCrop } from "@/lib/session";
import { supabase } from "@/integrations/supabase/client";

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
  /** Third screen (extra data block of the sheet); width 0 or missing = the sheet has none. */
  extra_x?: number; extra_y?: number; extra_width?: number; extra_height?: number;
}

type Tab = "front" | "back" | "extra" | "qrcode";
type Images = Partial<Record<Tab, string>>;

const hasExtra = (crop: CropSettings | null) => !!crop && Number(crop.extra_width) > 0 && Number(crop.extra_height) > 0;

// Cache for processed images (versioned by document + crop settings)
const imageCache: Record<string, Images> = {};

const getCropSignature = (crop: CropSettings | null) => {
  if (!crop) return "no-crop";
  return [
    crop.front_x, crop.front_y, crop.front_width, crop.front_height,
    crop.back_x, crop.back_y, crop.back_width, crop.back_height,
    crop.qr_x, crop.qr_y, crop.qr_width, crop.qr_height,
    crop.extra_x ?? 0, crop.extra_y ?? 0, crop.extra_width ?? 0, crop.extra_height ?? 0,
  ].join("_");
};

const buildCropCacheKey = (doc: DocData, crop: CropSettings | null) => {
  const pdfSignature = doc.original_pdf_url || "no-pdf";
  return `rg_images_${doc.id}_v2_${doc.updated_at}_${getCropSignature(crop)}_${pdfSignature}`;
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

const CROP_FIELDS = "front_x, front_y, front_width, front_height, back_x, back_y, back_width, back_height, qr_x, qr_y, qr_width, qr_height, extra_x, extra_y, extra_width, extra_height";

const SLIDE_LABEL: Record<Tab, string> = { front: "Frente", back: "Meio", extra: "Verso", qrcode: "QR Code" };

const DocumentViewer = () => {
  const [doc, setDoc] = useState<DocData | null>(null);
  const [searchParams] = useSearchParams();
  const [slides, setSlides] = useState<Tab[]>(["front", "back", "qrcode"]);
  const [activeTab, setActiveTab] = useState<Tab>(() => {
    const aba = searchParams.get("aba");
    return aba === "back" || aba === "qrcode" || aba === "extra" ? aba : "front";
  });
  const [isExpired, setIsExpired] = useState(false);
  const [processedImages, setProcessedImages] = useState<Images | null>(null);
  const [processing, setProcessing] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [shareNote, setShareNote] = useState("");
  const menuRef = useRef<HTMLDivElement>(null);
  // The original PDF is fetched in the background so the share sheet can open straight from the tap.
  const pdfFile = useRef<{ url: string; file: Promise<File | null> } | null>(null);
  // Only the cut for the latest crop settings may reach the screen.
  const wantedKey = useRef("");

  const preparePdf = useCallback((d: DocData | null): Promise<File | null> => {
    const url = d?.original_pdf_url;
    if (!d || !url) return Promise.resolve(null);
    if (pdfFile.current?.url === url) return pdfFile.current.file;
    const name = d.document_type === "cnh" ? "CNH-Nautica.pdf" : "Carteira-de-Identidade.pdf";
    const file = fetch(url)
      .then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.blob(); })
      .then((b) => new File([b], name, { type: "application/pdf" }))
      .catch(() => { if (pdfFile.current?.url === url) pdfFile.current = null; return null; });
    pdfFile.current = { url, file };
    return file;
  }, []);

  useEffect(() => { void preparePdf(doc); }, [doc, preparePdf]);

  useEffect(() => {
    if (!menuOpen) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent) { if (e.key === "Escape") setMenuOpen(false); return; }
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => { document.removeEventListener("pointerdown", close); document.removeEventListener("keydown", close); };
  }, [menuOpen]);

  const shareDocument = async () => {
    if (sharing) return;
    setSharing(true);
    setShareNote("");
    try {
      const file = await preparePdf(doc);
      if (!file) { setShareNote("Documento original indisponível."); return; }
      if (navigator.canShare?.({ files: [file] })) {
        try { await navigator.share({ files: [file], title: file.name }); setMenuOpen(false); return; }
        catch (e) { if ((e as DOMException).name === "AbortError") return; }
      }
      downloadBlob(file, file.name);
      setMenuOpen(false);
    } finally {
      setSharing(false);
    }
  };

  const processPdfCrops = useCallback(async (pdfUrl: string, cropSettings: CropSettings, cacheKey: string) => {
    wantedKey.current = cacheKey;
    if (imageCache[cacheKey]) {
      setProcessedImages(imageCache[cacheKey]);
      return;
    }

    setProcessing(true);
    try {
      const pdfjsLib = await loadPdfJs();
      const response = await fetch(pdfUrl);
      const arrayBuffer = await response.arrayBuffer();
      const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
      const page = await pdf.getPage(1);
      const viewport = page.getViewport({ scale: 3 }); // High quality

      const fullCanvas = document.createElement("canvas");
      fullCanvas.width = viewport.width;
      fullCanvas.height = viewport.height;
      const ctx = fullCanvas.getContext("2d")!;
      await page.render({ canvasContext: ctx, viewport }).promise;

      // The cards are shown standing up (turned 90°); the QR code stays as it is.
      const regions: { key: Tab; prefix: string; rotate: boolean }[] = [
        { key: "front", prefix: "front", rotate: true },
        { key: "back", prefix: "back", rotate: true },
        ...(hasExtra(cropSettings) ? [{ key: "extra" as Tab, prefix: "extra", rotate: true }] : []),
        { key: "qrcode", prefix: "qr", rotate: false },
      ];

      const results: Images = {};
      const value = (name: string) => Number((cropSettings as unknown as Record<string, number>)[name]) || 0;

      for (const { key, prefix, rotate } of regions) {
        const cx = Math.round((value(`${prefix}_x`) / 100) * fullCanvas.width);
        const cy = Math.round((value(`${prefix}_y`) / 100) * fullCanvas.height);
        const cw = Math.max(1, Math.round((value(`${prefix}_width`) / 100) * fullCanvas.width));
        const ch = Math.max(1, Math.round((value(`${prefix}_height`) / 100) * fullCanvas.height));

        const out = document.createElement("canvas");
        out.width = rotate ? ch : cw;
        out.height = rotate ? cw : ch;
        const octx = out.getContext("2d")!;
        octx.fillStyle = "#ffffff";
        octx.fillRect(0, 0, out.width, out.height);
        if (rotate) {
          octx.translate(ch, 0);
          octx.rotate(Math.PI / 2);
        }
        octx.drawImage(fullCanvas, cx, cy, cw, ch, 0, 0, cw, ch);
        results[key] = rotate ? out.toDataURL("image/jpeg", 0.92) : out.toDataURL("image/png");
      }

      imageCache[cacheKey] = results;
      try {
        localStorage.setItem(cacheKey, JSON.stringify(results));
      } catch {
        // localStorage might be full, ignore
      }
      if (wantedKey.current === cacheKey) setProcessedImages(results);
    } catch (err) {
      console.error("PDF processing failed:", err);
    } finally {
      if (wantedKey.current === cacheKey) setProcessing(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    const session = localStorage.getItem("rg_session");
    if (!session) { navigate("/"); return; }
    if (localStorage.getItem("rg_face_token")) { navigate("/reconhecimento-facial", { replace: true }); return; }
    try {
      const parsed: DocData = JSON.parse(session);
      const expired = new Date(parsed.expires_at) <= new Date();
      setIsExpired(expired);
      setDoc(parsed);
      if (expired) return;

      let cropSettings: CropSettings | null = null;
      const cropSettingsStr = localStorage.getItem("rg_crop_settings");
      if (cropSettingsStr) {
        try { cropSettings = JSON.parse(cropSettingsStr) as CropSettings; } catch { console.error("Failed to parse crop settings"); }
      }

      // Images that came ready from the API win over cutting the sheet on the device.
      if (parsed.front_image_url && parsed.back_image_url && parsed.qr_code_image_url) {
        setSlides(["front", "back", "qrcode"]);
        setProcessedImages({ front: parsed.front_image_url, back: parsed.back_image_url, qrcode: parsed.qr_code_image_url });
        return;
      }

      const show = (crop: CropSettings | null) => {
        setSlides(hasExtra(crop) ? ["front", "back", "extra", "qrcode"] : ["front", "back", "qrcode"]);
        const cacheKey = buildCropCacheKey(parsed, crop);
        wantedKey.current = cacheKey;
        if (imageCache[cacheKey]) { setProcessedImages(imageCache[cacheKey]); return; }
        const cachedImages = localStorage.getItem(cacheKey);
        if (cachedImages) {
          try {
            const imgs = JSON.parse(cachedImages) as Images;
            setProcessedImages(imgs);
            imageCache[cacheKey] = imgs;
            return;
          } catch { /* cut again */ }
        }
        if (parsed.original_pdf_url && crop) {
          setProcessedImages(null);
          clearDocumentImageCaches(parsed.id);
          processPdfCrops(parsed.original_pdf_url, crop, cacheKey);
        }
      };
      show(cropSettings);

      // The owner can move the crops at any time: the latest ones replace what was saved at sign-in.
      const kind = parsed.document_type === "cnh" ? "cnh" : "rg";
      void supabase.from("crop_settings").select(CROP_FIELDS).eq("name", kind === "cnh" ? "cnh" : "default").maybeSingle()
        .then(({ data, error }) => {
          if (cancelled || error || !data) return;
          const fresh = data as unknown as CropSettings;
          storeCrop(kind, fresh, parsed.id);
          if (getCropSignature(fresh) !== getCropSignature(cropSettings)) show(fresh);
        });
    } catch { navigate("/"); }
    return () => { cancelled = true; };
  }, [navigate, processPdfCrops]);

  useEffect(() => { setZoomed(false); }, [activeTab]);

  if (!doc) return null;

  const expiresDate = new Date(doc.expires_at).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });
  const daysRemaining = Math.ceil((new Date(doc.expires_at).getTime() - Date.now()) / (1000 * 60 * 60 * 24));
  const isCnh = doc.document_type === "cnh";

  const handleLogout = () => {
    const docId = doc?.id;
    logout();
    if (docId) clearDocumentImageCaches(docId);
    navigate("/");
  };

  if (isExpired) {
    return (
      <div className="min-h-[100dvh] bg-background flex flex-col items-center justify-center px-6">
        <div className="bg-card rounded-xl shadow-lg border border-border p-8 max-w-md w-full text-center">
          <div className="w-16 h-16 rounded-full bg-destructive/10 flex items-center justify-center mx-auto mb-4">
            <AlertTriangle className="w-8 h-8 text-destructive" />
          </div>
          <h1 className="text-xl font-bold text-foreground mb-2">{isCnh ? "CNH Náutica expirada" : "RG Digital Expirado"}</h1>
          <p className="text-muted-foreground mb-2">
            Seu documento expirou em <strong className="text-foreground">{expiresDate}</strong>.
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

  const index = Math.max(0, slides.indexOf(activeTab));
  const current = slides[index];
  const go = (i: number) => { if (i >= 0 && i < slides.length) setActiveTab(slides[i]); };
  const imageUrl = processedImages?.[current] || null;

  const onTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0];
    touchStart.current = e.touches.length === 1 ? { x: t.clientX, y: t.clientY } : null;
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    const start = touchStart.current;
    touchStart.current = null;
    if (!start || zoomed) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.5) go(index + (dx < 0 ? 1 : -1));
  };

  const placeholder = processing ? (
    <div className="flex flex-col items-center justify-center gap-3">
      <Loader2 className="w-8 h-8 animate-spin text-primary" />
      <p className="text-sm text-muted-foreground">Processando documento...</p>
    </div>
  ) : (
    <p className="text-sm text-muted-foreground">Documento não disponível</p>
  );

  return (
    <div className="h-app bg-white flex flex-col overflow-hidden">
      <header className="shrink-0 flex items-center justify-between pl-[8px] pr-[14px] pt-[10px]">
        <img src={govbrLogo} alt="gov.br" className="h-[26px] w-auto object-contain" decoding="sync" />
        <button type="button" onClick={() => navigate("/carteira")} aria-label="Fechar" className="p-1 text-primary">
          <X className="w-[22px] h-[22px]" strokeWidth={2.2} />
        </button>
      </header>
      <p className="shrink-0 self-center mt-[8px] bg-[#ffcd07] text-[#168821] text-[10px] leading-none px-[5px] py-[4px]">DOCUMENTO DE IDENTIFICAÇÃO</p>

      {daysRemaining <= 15 && daysRemaining > 0 && (
        <p role="status" className="shrink-0 mx-4 mt-2 rounded bg-[#fff5c2] px-3 py-1.5 text-center text-[12px] text-[#333]">
          Seu documento expira em <strong>{daysRemaining} dia{daysRemaining !== 1 ? "s" : ""}</strong>. Fale com o vendedor para renovar.
        </p>
      )}

      <div className="flex-1 min-h-0 px-3 pt-3 pb-1" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
        {current === "qrcode" ? (
          <div className="h-full flex flex-col items-center justify-between text-center font-bold text-[13px] leading-[1.45] text-[#1b1b1b] px-3 pb-4">
            <p>
              {isCnh
                ? "Este documento digital pode ser utilizado para sua identificação."
                : "Este documento digital pode ser utilizado para sua identificação, não sendo necessária a apresentação de documento complementar, conforme Decreto nº 10.977, de 23 de fevereiro de 2022."}
            </p>
            <div className={`min-h-0 flex-1 w-full flex items-center justify-center py-3 ${zoomed ? "overflow-auto" : ""}`}>
              {imageUrl
                ? <img src={imageUrl} alt="QR Code do documento" className={zoomed ? "w-full h-auto" : "w-[56%] max-h-full object-contain"} />
                : placeholder}
            </div>
            <p className="max-w-[290px]">
              {isCnh
                ? "Verifique a autenticidade do documento lendo o QR code."
                : "Verifique a autenticidade da Carteira de Identidade Nacional lendo o QR code com o aplicativo Carteira Identidade Nacional."}
            </p>
          </div>
        ) : zoomed && imageUrl ? (
          <div className="h-full overflow-auto overscroll-contain">
            <img src={imageUrl} alt={`Documento - ${SLIDE_LABEL[current]} ampliado`} className="block w-[190%] max-w-none h-auto" />
          </div>
        ) : (
          <div className="h-full flex items-center justify-center">
            {imageUrl
              ? <img src={imageUrl} alt={`Documento - ${SLIDE_LABEL[current]}`} className="max-w-full max-h-full object-contain" />
              : placeholder}
          </div>
        )}
      </div>

      <div className="shrink-0 relative flex items-center justify-between px-4 pb-[10px]">
        <button type="button" onClick={() => setZoomed((z) => !z)} aria-label={zoomed ? "Reduzir" : "Ampliar"} aria-pressed={zoomed}
          className="w-[54px] h-[54px] rounded-[14px] bg-white text-[#555] shadow-[0_2px_8px_rgba(0,0,0,0.3)] flex items-center justify-center active:scale-95 transition-transform">
          {zoomed ? <ZoomOut className="w-6 h-6" strokeWidth={2.6} /> : <ZoomIn className="w-6 h-6" strokeWidth={2.6} />}
        </button>

        <div className="flex-1 flex items-center justify-between pl-[10px] pr-[12px] text-[#0c326f]">
          <button type="button" onClick={() => go(index - 1)} aria-label="Tela anterior"
            className={`p-1 ${index === 0 ? "invisible" : ""}`}><ChevronLeft className="w-[18px] h-[18px]" strokeWidth={2.6} /></button>
          <ol className="flex items-center gap-[13px]" aria-label="Telas do documento">
            {slides.map((s, i) => (
              <li key={s}>
                <button type="button" onClick={() => go(i)} aria-label={SLIDE_LABEL[s]} aria-current={i === index ? "true" : undefined}
                  className={`block w-[9px] h-[9px] rounded-full ${i === index ? "bg-[#2c4a85]" : "bg-[#9db3d3]"}`} />
              </li>
            ))}
          </ol>
          <button type="button" onClick={() => go(index + 1)} aria-label="Próxima tela"
            className={`p-1 ${index === slides.length - 1 ? "invisible" : ""}`}><ChevronRight className="w-[18px] h-[18px]" strokeWidth={2.6} /></button>
        </div>

        <div ref={menuRef} className="relative">
          {menuOpen && (
            <div role="menu" className="absolute bottom-[64px] right-0 w-max rounded-[12px] bg-white py-2 shadow-[0_4px_18px_rgba(0,0,0,0.28)] animate-fade-in">
              <button type="button" role="menuitem" onClick={() => void shareDocument()} disabled={sharing}
                className="w-full flex items-center gap-3 px-4 py-3 text-left whitespace-nowrap text-[15px] font-semibold text-[#0c326f] active:bg-[#eef3fb] disabled:opacity-60">
                {sharing ? <Loader2 className="w-5 h-5 animate-spin" /> : <Share2 className="w-5 h-5" strokeWidth={2.4} />}
                Compartilhar documento
              </button>
              {shareNote && <p role="status" className="px-4 pb-2 text-[12px] text-destructive">{shareNote}</p>}
            </div>
          )}
          <button type="button" aria-label="Mais opções" aria-haspopup="menu" aria-expanded={menuOpen}
            onClick={() => { setShareNote(""); setMenuOpen((o) => !o); }}
            className="w-[54px] h-[54px] rounded-[14px] bg-[#168821] text-white shadow-[0_2px_8px_rgba(0,0,0,0.3)] flex items-center justify-center active:scale-95 transition-transform">
            <MoreVertical className="w-6 h-6" strokeWidth={2.6} />
          </button>
        </div>
      </div>

      <div className="shrink-0 h-[72px]" aria-hidden />
      <BottomNav active="carteira" />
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
