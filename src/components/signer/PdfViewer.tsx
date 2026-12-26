import { useCallback, useEffect, useRef, useState } from "react";
import * as pdfjs from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { Loader2, Minus, PanelLeft, Plus, Search } from "lucide-react";
import { STAMP_WIDTH_SHARE, clampPlacement, stampShare, type Placement } from "@/lib/signer";

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

interface PageSize { w: number; h: number }

interface Props {
  bytes: Uint8Array;
  /** "frame": dark reader with toolbar (choosing the spot). "plain": clean pages (reading the result). */
  variant?: "frame" | "plain";
  placement?: Placement | null;
  onPlace?: (p: Placement) => void;
  className?: string;
}

const PageCanvas = ({ doc, index, width, size, root }: {
  doc: pdfjs.PDFDocumentProxy; index: number; width: number; size: PageSize; root: HTMLElement | null;
}) => {
  const holder = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [visible, setVisible] = useState(index === 0);

  useEffect(() => {
    const el = holder.current;
    if (!el || !root) return;
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { root, rootMargin: "700px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, [root]);

  useEffect(() => {
    if (!visible) return;
    let task: pdfjs.RenderTask | null = null;
    let cancelled = false;
    (async () => {
      const page = await doc.getPage(index + 1);
      if (cancelled || !canvas.current) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 3);
      const viewport = page.getViewport({ scale: (width / size.w) * dpr });
      const c = canvas.current;
      c.width = Math.floor(viewport.width);
      c.height = Math.floor(viewport.height);
      task = page.render({ canvas: c, viewport });
      await task.promise.catch(() => undefined);
    })();
    return () => { cancelled = true; task?.cancel(); };
  }, [visible, doc, index, width, size.w]);

  return (
    <div ref={holder} className="absolute inset-0">
      <canvas ref={canvas} className="w-full h-full block" />
    </div>
  );
};

const PdfViewer = ({ bytes, variant = "frame", placement, onPlace, className = "" }: Props) => {
  const [doc, setDoc] = useState<pdfjs.PDFDocumentProxy | null>(null);
  const [sizes, setSizes] = useState<PageSize[]>([]);
  const [failed, setFailed] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [current, setCurrent] = useState(1);
  const [pageInput, setPageInput] = useState("1");
  const [boxWidth, setBoxWidth] = useState(0);
  const scroller = useRef<HTMLDivElement>(null);
  const pageRefs = useRef<(HTMLDivElement | null)[]>([]);
  const drag = useRef<number | null>(null);
  const plain = variant === "plain";

  useEffect(() => {
    let cancelled = false;
    const task = pdfjs.getDocument({ data: bytes.slice() });
    task.promise.then(async (pdf) => {
      const list: PageSize[] = [];
      for (let i = 1; i <= pdf.numPages; i++) {
        const v = (await pdf.getPage(i)).getViewport({ scale: 1 });
        list.push({ w: v.width, h: v.height });
      }
      if (cancelled) return;
      setSizes(list);
      setDoc(pdf);
    }).catch(() => { if (!cancelled) setFailed(true); });
    return () => { cancelled = true; task.destroy(); };
  }, [bytes]);

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const update = () => setBoxWidth(el.clientWidth);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [doc]);

  const pageWidth = Math.max(120, (boxWidth - (plain ? 0 : 28)) * zoom);

  const onScroll = useCallback(() => {
    const el = scroller.current;
    if (!el) return;
    const mid = el.scrollTop + el.clientHeight / 3;
    let found = 1;
    pageRefs.current.forEach((p, i) => { if (p && p.offsetTop <= mid) found = i + 1; });
    setCurrent(found);
    setPageInput(String(found));
  }, []);

  const goTo = (n: number) => {
    const target = pageRefs.current[Math.min(Math.max(1, n), sizes.length) - 1];
    if (target && scroller.current) scroller.current.scrollTo({ top: target.offsetTop - 8 });
  };

  const placeFromEvent = (e: { clientX: number; clientY: number }, index: number) => {
    const el = pageRefs.current[index];
    if (!el || !onPlace) return;
    const r = el.getBoundingClientRect();
    const size = sizes[index];
    onPlace(clampPlacement({
      page: index,
      cx: (e.clientX - r.left) / r.width,
      cy: (e.clientY - r.top) / r.height,
    }, size.w, size.h));
  };

  if (failed) {
    return <div className={`flex items-center justify-center text-sm text-red-600 bg-white p-6 ${className}`}>Não foi possível exibir este documento.</div>;
  }

  const Frame = plain ? "div" : "div";
  return (
    <Frame className={`${plain ? "bg-white" : "bg-[#3f3f3f] border-2 border-[#2c2c2c]"} flex flex-col ${className}`}>
      {!plain && (
        <div className="h-12 shrink-0 bg-[#474747] flex items-center gap-3 px-3 text-[#e9e9e9] shadow">
          <PanelLeft className="w-5 h-5" aria-hidden />
          <Search className="w-5 h-5 ml-2" aria-hidden />
          <div className="mx-auto flex items-center gap-2 text-[15px]">
            <input aria-label="Página" value={pageInput} inputMode="numeric"
              onChange={(e) => setPageInput(e.target.value.replace(/\D/g, ""))}
              onKeyDown={(e) => { if (e.key === "Enter") goTo(Number(pageInput) || 1); }}
              onBlur={() => goTo(Number(pageInput) || 1)}
              className="w-14 h-8 rounded-sm bg-[#2f2f2f] text-right px-2 text-[#e9e9e9] outline-none" />
            <span>de {sizes.length || 1}</span>
          </div>
          <button type="button" aria-label="Diminuir zoom" onClick={() => setZoom((z) => Math.max(0.6, +(z - 0.25).toFixed(2)))}><Minus className="w-5 h-5" /></button>
          <button type="button" aria-label="Aumentar zoom" onClick={() => setZoom((z) => Math.min(3, +(z + 0.25).toFixed(2)))}><Plus className="w-5 h-5" /></button>
        </div>
      )}

      <div ref={scroller} onScroll={onScroll} className="relative flex-1 min-h-0 overflow-auto">
        {plain && doc && (
          <span className="sticky top-3 left-3 z-10 ml-3 mt-3 inline-block rounded-full bg-white shadow-md border border-[#ddd] px-4 py-2 text-[15px] text-[#222]">
            {current} de {sizes.length}
          </span>
        )}
        {!doc && (
          <div className="h-full min-h-[200px] flex items-center justify-center text-white/80"><Loader2 className="w-7 h-7 animate-spin" /></div>
        )}
        {doc && sizes.map((size, i) => {
          const h = (pageWidth * size.h) / size.w;
          const share = stampShare(size.w, size.h);
          const showBox = !!placement && placement.page === i;
          const fontBase = pageWidth * STAMP_WIDTH_SHARE;
          return (
            <div key={i} className="min-w-fit" style={{ padding: plain ? "0 0 8px" : "8px 14px" }}>
              <div ref={(el) => { pageRefs.current[i] = el; }}
                className={`relative bg-white mx-auto ${plain ? "" : "shadow-lg"} ${onPlace ? "cursor-crosshair" : ""}`}
                style={{ width: pageWidth, height: h }}
                onClick={onPlace ? (e) => { if (drag.current === null) placeFromEvent(e, i); } : undefined}>
                <PageCanvas doc={doc} index={i} width={pageWidth} size={size} root={scroller.current} />
                {showBox && placement && (
                  <div
                    className="absolute flex flex-col items-center justify-center text-center overflow-hidden touch-none cursor-grab"
                    style={{
                      left: `${(placement.cx - share.w / 2) * 100}%`, top: `${(placement.cy - share.h / 2) * 100}%`,
                      width: `${share.w * 100}%`, height: `${share.h * 100}%`,
                      border: "2px dashed #e89a1e", background: "rgba(255,248,230,0.75)",
                      boxShadow: "0 0 10px 3px rgba(255,160,30,0.7)", borderRadius: 2,
                    }}
                    onPointerDown={(e) => { drag.current = e.pointerId; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); e.stopPropagation(); }}
                    onPointerMove={(e) => { if (drag.current === e.pointerId) placeFromEvent(e, i); }}
                    onPointerUp={(e) => { if (drag.current === e.pointerId) setTimeout(() => { drag.current = null; }, 0); }}
                    onPointerCancel={() => { drag.current = null; }}
                    onClick={(e) => e.stopPropagation()}
                  >
                    <span className="font-bold text-[#222] leading-tight" style={{ fontSize: fontBase * 0.058 }}>Área da assinatura</span>
                    <span className="text-[#333] leading-[1.15] px-1" style={{ fontSize: fontBase * 0.04 }}>
                      Tome cuidado para não esconder uma informação importante do documento.
                    </span>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </Frame>
  );
};

export default PdfViewer;
