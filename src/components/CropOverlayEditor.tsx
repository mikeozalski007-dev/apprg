import { useState, useRef, useEffect, useCallback } from "react";
import { Upload, Move, Maximize2, AlertCircle } from "lucide-react";

interface CropRegion {
  x: number; y: number; width: number; height: number;
}

interface CropSettings {
  id: string;
  front_x: number; front_y: number; front_width: number; front_height: number;
  back_x: number; back_y: number; back_width: number; back_height: number;
  qr_x: number; qr_y: number; qr_width: number; qr_height: number;
  extra_x: number; extra_y: number; extra_width: number; extra_height: number;
}

interface Props {
  cropSettings: CropSettings;
  onCropChange: (settings: CropSettings) => void;
}

type DragMode = "move" | "resize-br" | "resize-bl" | "resize-tr" | "resize-tl" | "resize-r" | "resize-l" | "resize-t" | "resize-b" | null;

const REGIONS = [
  { key: "front", label: "FRENTE", color: "#1e64c8", bgColor: "rgba(30,100,200,0.25)", borderColor: "rgba(30,100,200,0.8)" },
  { key: "back", label: "MEIO", color: "#c89620", bgColor: "rgba(200,150,30,0.25)", borderColor: "rgba(200,150,30,0.8)" },
  { key: "qr", label: "QR CODE", color: "#1eb450", bgColor: "rgba(30,180,80,0.25)", borderColor: "rgba(30,180,80,0.8)" },
  // Screens follow the sheet from top to bottom: front, middle (key "back") and back (key "extra"). Width 0 on the last one = the sheet has only two blocks.
  { key: "extra", label: "VERSO", color: "#8a3fc8", bgColor: "rgba(138,63,200,0.22)", borderColor: "rgba(138,63,200,0.8)" },
] as const;

const CropOverlayEditor = ({ cropSettings, onCropChange }: Props) => {
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [loadingPdf, setLoadingPdf] = useState(false);
  const [dragging, setDragging] = useState<{ regionKey: string; mode: DragMode; startX: number; startY: number; startRegion: CropRegion } | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const getRegion = (key: string): CropRegion => ({
    x: (cropSettings as any)[`${key}_x`] ?? 0,
    y: (cropSettings as any)[`${key}_y`] ?? 0,
    width: (cropSettings as any)[`${key}_width`] ?? 10,
    height: (cropSettings as any)[`${key}_height`] ?? 10,
  });

  const updateRegion = (key: string, region: CropRegion) => {
    const clamped = {
      x: Math.max(0, Math.min(100 - region.width, region.x)),
      y: Math.max(0, Math.min(100 - region.height, region.y)),
      width: Math.max(key === "extra" ? 0 : 2, Math.min(100, region.width)),
      height: Math.max(key === "extra" ? 0 : 2, Math.min(100, region.height)),
    };
    onCropChange({
      ...cropSettings,
      [`${key}_x`]: Math.round(clamped.x * 100) / 100,
      [`${key}_y`]: Math.round(clamped.y * 100) / 100,
      [`${key}_width`]: Math.round(clamped.width * 100) / 100,
      [`${key}_height`]: Math.round(clamped.height * 100) / 100,
    });
  };

  const handlePdfUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.type !== "application/pdf") {
      setPdfError("Apenas arquivos PDF são permitidos!");
      e.target.value = "";
      return;
    }

    setPdfError(null);
    setLoadingPdf(true);

    try {
      // Dynamically load pdf.js from CDN to avoid build issues
      const pdfjsLib = await loadPdfJs();
      const arrayBuffer = await file.arrayBuffer();
      const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
      const page = await pdf.getPage(1);
      const viewport = page.getViewport({ scale: 2 });
      const canvas = document.createElement("canvas");
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      const ctx = canvas.getContext("2d")!;
      await page.render({ canvasContext: ctx, viewport }).promise;
      setImageDataUrl(canvas.toDataURL("image/png"));
    } catch (err) {
      console.error("PDF render failed:", err);
      setPdfError("Erro ao processar o PDF. Tente novamente.");
    } finally {
      setLoadingPdf(false);
    }
  };

  const getMousePercent = useCallback((e: React.MouseEvent): { px: number; py: number } => {
    if (!containerRef.current) return { px: 0, py: 0 };
    const rect = containerRef.current.getBoundingClientRect();
    return {
      px: ((e.clientX - rect.left) / rect.width) * 100,
      py: ((e.clientY - rect.top) / rect.height) * 100,
    };
  }, []);

  const handleMouseDown = (e: React.MouseEvent, regionKey: string, mode: DragMode) => {
    e.preventDefault();
    e.stopPropagation();
    const { px, py } = getMousePercent(e);
    setDragging({ regionKey, mode, startX: px, startY: py, startRegion: getRegion(regionKey) });
  };

  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    if (!dragging) return;
    const { px, py } = getMousePercent(e);
    const dx = px - dragging.startX;
    const dy = py - dragging.startY;
    const r = dragging.startRegion;

    let newRegion: CropRegion;

    switch (dragging.mode) {
      case "move":
        newRegion = { ...r, x: r.x + dx, y: r.y + dy };
        break;
      case "resize-br":
        newRegion = { ...r, width: r.width + dx, height: r.height + dy };
        break;
      case "resize-bl":
        newRegion = { x: r.x + dx, y: r.y, width: r.width - dx, height: r.height + dy };
        break;
      case "resize-tr":
        newRegion = { x: r.x, y: r.y + dy, width: r.width + dx, height: r.height - dy };
        break;
      case "resize-tl":
        newRegion = { x: r.x + dx, y: r.y + dy, width: r.width - dx, height: r.height - dy };
        break;
      case "resize-r":
        newRegion = { ...r, width: r.width + dx };
        break;
      case "resize-l":
        newRegion = { x: r.x + dx, y: r.y, width: r.width - dx, height: r.height };
        break;
      case "resize-t":
        newRegion = { x: r.x, y: r.y + dy, width: r.width, height: r.height - dy };
        break;
      case "resize-b":
        newRegion = { ...r, height: r.height + dy };
        break;
      default:
        return;
    }

    updateRegion(dragging.regionKey, newRegion);
  }, [dragging, getMousePercent]);

  const handleMouseUp = useCallback(() => {
    setDragging(null);
  }, []);

  const handleStyle = (color: string): React.CSSProperties => ({
    width: 12, height: 12, backgroundColor: color, border: "2px solid white",
    position: "absolute", borderRadius: 2, zIndex: 20,
    boxShadow: "0 1px 4px rgba(0,0,0,0.5)",
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3 p-3 rounded-lg bg-muted/50 border border-border">
        <Upload className="w-5 h-5 text-primary shrink-0" />
        <div className="flex-1">
          <p className="text-sm font-medium text-foreground mb-1">Carregar PDF modelo</p>
          <p className="text-xs text-muted-foreground">Apenas arquivos PDF são aceitos</p>
        </div>
        <label className="govbr-btn text-sm px-4 py-2 cursor-pointer">
          {loadingPdf ? "Processando..." : "Escolher PDF"}
          <input type="file" accept=".pdf,application/pdf" onChange={handlePdfUpload} className="hidden" disabled={loadingPdf} />
        </label>
      </div>

      {pdfError && (
        <div className="flex items-center gap-2 p-3 rounded-lg bg-destructive/10 text-destructive text-sm">
          <AlertCircle className="w-4 h-4 shrink-0" />
          {pdfError}
        </div>
      )}

      {imageDataUrl ? (
        <div className="space-y-3">
          <div className="flex items-center gap-4 text-xs text-muted-foreground">
            <span className="flex items-center gap-1"><Move className="w-3 h-3" /> Arraste para mover</span>
            <span className="flex items-center gap-1"><Maximize2 className="w-3 h-3" /> Arraste as bordas para redimensionar</span>
          </div>

          {/* Legend */}
          <div className="flex flex-wrap gap-4">
            {REGIONS.map(r => (
              <div key={r.key} className="flex items-center gap-2 text-xs font-medium">
                <div className="w-3 h-3 rounded-sm" style={{ backgroundColor: r.color }} />
                <span>{r.label}</span>
              </div>
            ))}
          </div>

          {/* Interactive overlay area */}
          <div
            ref={containerRef}
            className="relative w-full rounded-lg border-2 border-border overflow-hidden select-none"
            style={{ cursor: dragging ? (dragging.mode === "move" ? "grabbing" : "nwse-resize") : "default" }}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onMouseLeave={handleMouseUp}
          >
            <img src={imageDataUrl} alt="PDF Preview" className="w-full block" draggable={false} />

            {REGIONS.map(({ key, label, bgColor, borderColor, color }) => {
              const region = getRegion(key);
              return (
                <div
                  key={key}
                  style={{
                    position: "absolute",
                    left: `${region.x}%`, top: `${region.y}%`,
                    width: `${region.width}%`, height: `${region.height}%`,
                    backgroundColor: bgColor,
                    border: `2px solid ${borderColor}`,
                    cursor: dragging ? undefined : "grab",
                    zIndex: 10,
                  }}
                  onMouseDown={(e) => handleMouseDown(e, key, "move")}
                >
                  {/* Label */}
                  <div style={{
                    position: "absolute", top: 4, left: 4, fontSize: 11, fontWeight: 700,
                    color: "white", backgroundColor: color, padding: "2px 6px", borderRadius: 3,
                    textShadow: "0 1px 2px rgba(0,0,0,0.3)", lineHeight: 1.2, pointerEvents: "none",
                    whiteSpace: "nowrap",
                  }}>
                    {label}
                  </div>

                  {/* Coordinates display */}
                  <div style={{
                    position: "absolute", bottom: 4, right: 4, fontSize: 9, fontFamily: "monospace",
                    color: "white", backgroundColor: "rgba(0,0,0,0.6)", padding: "2px 4px", borderRadius: 2,
                    pointerEvents: "none", whiteSpace: "nowrap",
                  }}>
                    {region.x.toFixed(1)}%, {region.y.toFixed(1)}% — {region.width.toFixed(1)}×{region.height.toFixed(1)}%
                  </div>

                  {/* Resize handles - Corners */}
                  <div style={{ ...handleStyle(color), top: -6, left: -6, cursor: "nwse-resize" }}
                    onMouseDown={(e) => handleMouseDown(e, key, "resize-tl")} />
                  <div style={{ ...handleStyle(color), top: -6, right: -6, cursor: "nesw-resize" }}
                    onMouseDown={(e) => handleMouseDown(e, key, "resize-tr")} />
                  <div style={{ ...handleStyle(color), bottom: -6, left: -6, cursor: "nesw-resize" }}
                    onMouseDown={(e) => handleMouseDown(e, key, "resize-bl")} />
                  <div style={{ ...handleStyle(color), bottom: -6, right: -6, cursor: "nwse-resize" }}
                    onMouseDown={(e) => handleMouseDown(e, key, "resize-br")} />
                  {/* Edges */}
                  <div style={{ ...handleStyle(color), top: -6, left: "50%", transform: "translateX(-50%)", cursor: "ns-resize" }}
                    onMouseDown={(e) => handleMouseDown(e, key, "resize-t")} />
                  <div style={{ ...handleStyle(color), bottom: -6, left: "50%", transform: "translateX(-50%)", cursor: "ns-resize" }}
                    onMouseDown={(e) => handleMouseDown(e, key, "resize-b")} />
                  <div style={{ ...handleStyle(color), left: -6, top: "50%", transform: "translateY(-50%)", cursor: "ew-resize" }}
                    onMouseDown={(e) => handleMouseDown(e, key, "resize-l")} />
                  <div style={{ ...handleStyle(color), right: -6, top: "50%", transform: "translateY(-50%)", cursor: "ew-resize" }}
                    onMouseDown={(e) => handleMouseDown(e, key, "resize-r")} />
                </div>
              );
            })}
          </div>

          {/* Numeric values table */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {REGIONS.map(({ key, label, color }) => {
              const region = getRegion(key);
              return (
                <div key={key} className="rounded-lg border border-border p-3 space-y-2" style={{ borderLeftColor: color, borderLeftWidth: 3 }}>
                  <p className="text-xs font-bold" style={{ color }}>{label}</p>
                  <div className="grid grid-cols-2 gap-1.5">
                    {[
                      { l: "X", prop: "x" as const, v: region.x },
                      { l: "Y", prop: "y" as const, v: region.y },
                      { l: "Larg.", prop: "width" as const, v: region.width },
                      { l: "Alt.", prop: "height" as const, v: region.height },
                    ].map(({ l, prop, v }) => (
                      <div key={`${key}_${prop}`}>
                        <label className="text-[10px] text-muted-foreground">{l} (%)</label>
                        <input
                          type="number" step="0.1" min="0" max="100"
                          className="govbr-input text-xs py-1 px-2 w-full"
                          value={v}
                          onChange={(e) => {
                            const val = parseFloat(e.target.value) || 0;
                            updateRegion(key, { ...region, [prop]: val });
                          }}
                        />
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="w-full h-64 rounded-lg border-2 border-dashed border-border flex flex-col items-center justify-center text-muted-foreground gap-2">
          <Upload className="w-8 h-8 opacity-40" />
          <p className="text-sm">Carregue um arquivo PDF para visualizar e configurar os recortes</p>
        </div>
      )}
    </div>
  );
};

// Dynamically load pdf.js from CDN to avoid top-level await build issues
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

export default CropOverlayEditor;
