import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ChevronRight, Download, Hand, Lightbulb, Loader2, Menu, Plus, X } from "lucide-react";
import govbrLogo from "@/assets/govbr-logo.png";
import PdfViewer from "@/components/signer/PdfViewer";
import { useUserSession } from "@/hooks/use-user-session";
import { deliverFile } from "@/lib/download";
import {
  ALLOWED_EXTENSIONS, MAX_FILES, extensionOf, formatSize, signedFileName, uniqueNames, validateFile,
  type Placement,
} from "@/lib/signer";
import { SignerFileError, prepareFile, stampSignature } from "@/lib/signer-pdf";

interface Doc {
  id: string;
  name: string;
  size: number;
  bytes: Uint8Array;
  placement: Placement | null;
}

interface SignedDoc { name: string; bytes: Uint8Array }

type Phase = "pick" | "review" | "place" | "result";

const STEP_LABELS = ["Escolher\narquivo", "Assinar\narquivo", "Baixar\narquivo"];
const DEFAULT_PLACEMENT: Placement = { page: 0, cx: 0.5, cy: 0.86 };
const BADGE: Record<string, string> = {
  png: "#e11fd0", jpg: "#f08a00", jpeg: "#f08a00", pdf: "#e02b20", doc: "#1a5fe0", docx: "#1a5fe0", odt: "#0a9396",
};

const FileIcon = ({ ext }: { ext: string }) => (
  <span className="relative w-9 h-11 shrink-0 inline-block">
    <svg viewBox="0 0 36 44" className="absolute inset-0 w-full h-full" aria-hidden>
      <path d="M3 1h20l10 10v31a1.5 1.5 0 0 1-1.5 1.5h-28A1.5 1.5 0 0 1 2 42V2.5A1.5 1.5 0 0 1 3 1z" fill="#f4f4f4" stroke="#cfcfcf" />
      <path d="M23 1v10h10z" fill="#dcdcdc" />
    </svg>
    <span className="absolute left-0 bottom-1.5 px-[3px] py-[1px] text-[8px] font-extrabold text-white leading-none rounded-[2px] uppercase"
      style={{ background: BADGE[ext] ?? "#555" }}>{ext}</span>
  </span>
);

const Stepper = ({ step, compact }: { step: 1 | 2 | 3; compact?: boolean }) => (
  <ol className="grid grid-cols-3 relative">
    {[1, 2, 3].map((n) => {
      const active = n === step;
      return (
        <li key={n} className="relative flex flex-col items-center">
          {n > 1 && (
            <span className={`absolute top-[18px] right-1/2 w-full h-[2px] ${n === step ? "bg-[#0c326f]" : "bg-[#c5d6ee]"}`} aria-hidden />
          )}
          <span aria-current={active ? "step" : undefined}
            className={`relative z-10 w-[38px] h-[38px] rounded-full flex items-center justify-center text-[22px] border-2 ${
              active ? "bg-[#0c326f] border-[#0c326f] text-white font-bold" : "bg-white border-[#b9cdea] text-[#b9cdea]"}`}>
            {n}
          </span>
          {!compact && (
            <span className={`mt-2 text-center text-[17px] leading-snug whitespace-pre-line ${active ? "font-bold text-[#0c326f]" : "text-[#b9cdea]"}`}>
              {STEP_LABELS[n - 1]}
            </span>
          )}
        </li>
      );
    })}
  </ol>
);

const Signer = () => {
  const session = useUserSession();
  const navigate = useNavigate();
  const fileInput = useRef<HTMLInputElement>(null);
  const sentinel = useRef<HTMLDivElement>(null);

  const [phase, setPhase] = useState<Phase>("pick");
  const [done, setDone] = useState<Doc[]>([]);
  const [current, setCurrent] = useState<Doc | null>(null);
  const [signed, setSigned] = useState<SignedDoc[]>([]);
  const [loading, setLoading] = useState(false);
  const [signing, setSigning] = useState(false);
  const [error, setError] = useState("");
  const [modal, setModal] = useState(false);
  const [viewing, setViewing] = useState<SignedDoc | null>(null);
  const [stuck, setStuck] = useState(false);

  useEffect(() => {
    const el = sentinel.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setStuck(!e.isIntersecting && e.boundingClientRect.top < 0));
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const step: 1 | 2 | 3 = phase === "result" ? 3 : phase === "place" ? 2 : 1;
  const nameForStamp = useMemo(() => (session?.full_name ?? "").trim() || "TITULAR", [session]);
  if (!session) return null;

  const onPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError("");
    const invalid = validateFile(file.name, file.size);
    if (invalid) { setError(invalid); return; }
    setLoading(true);
    try {
      const prepared = await prepareFile(file);
      setCurrent({ id: crypto.randomUUID(), name: file.name, size: file.size, bytes: prepared.bytes, placement: null });
      setPhase("review");
    } catch (err) {
      setError(err instanceof SignerFileError ? err.message : "Não foi possível abrir este arquivo.");
    } finally {
      setLoading(false);
    }
  };

  const goPlace = () => {
    if (!current) return;
    setCurrent({ ...current, placement: current.placement ?? DEFAULT_PLACEMENT });
    setPhase("place");
  };

  const setPlacement = (p: Placement) => setCurrent((c) => (c ? { ...c, placement: p } : c));

  const loadAnother = () => {
    if (!current) return;
    setDone((d) => [...d, current]);
    setCurrent(null);
    setModal(false);
    setError("");
    setPhase("pick");
  };

  const signAll = async () => {
    if (!current) return;
    setModal(false);
    setSigning(true);
    setError("");
    try {
      const all = [...done, current];
      const when = new Date();
      const names = uniqueNames(all.map((d) => signedFileName(d.name)));
      const result: SignedDoc[] = [];
      for (let i = 0; i < all.length; i++) {
        const d = all[i];
        const bytes = await stampSignature(d.bytes, d.placement ?? DEFAULT_PLACEMENT, nameForStamp, when);
        result.push({ name: names[i], bytes });
      }
      setSigned(result);
      setPhase("result");
      window.scrollTo(0, 0);
    } catch (err) {
      console.error("Signing failed:", err);
      setError("Não foi possível assinar o arquivo. Tente novamente.");
    } finally {
      setSigning(false);
    }
  };

  const download = (d: SignedDoc) => { void deliverFile(new Blob([new Uint8Array(d.bytes)], { type: "application/pdf" }), d.name); };

  const downloadAll = async () => {
    const { default: JSZip } = await import("jszip");
    const zip = new JSZip();
    signed.forEach((d) => zip.file(d.name, d.bytes));
    const blob = await zip.generateAsync({ type: "blob", compression: "STORE" });
    void deliverFile(blob, "arquivos_assinados.zip");
  };

  const restart = () => {
    setDone([]); setCurrent(null); setSigned([]); setError(""); setPhase("pick");
    navigate("/inicio");
  };

  const limitReached = done.length + 1 >= MAX_FILES;
  const ext = current ? extensionOf(current.name) : "";

  return (
    <div className="min-h-[100dvh] bg-white text-[#222] font-raleway">
      <div className="mx-auto max-w-[520px] min-h-[100dvh] bg-white relative">
        {/* Top strip and header of the signer */}
        <div className="bg-[#0b2a5b] flex items-center gap-3 px-3 h-[30px] overflow-hidden">
          <span className="text-white font-extrabold text-[17px] tracking-tight leading-none">gov.br</span>
          <span className="text-[#e52207] font-bold text-[13px] tracking-tight whitespace-nowrap">CORONAVÍRUS (COVID-19)</span>
          <span className="ml-auto flex items-center gap-1 text-white text-[10.5px] font-bold whitespace-nowrap border-l border-white/30 pl-3">
            ACESSO À INFORMAÇÃO <ChevronRight className="w-4 h-4" strokeWidth={3} />
          </span>
        </div>
        <header className="bg-white flex items-center gap-3 px-3 h-[46px] shadow-[0_2px_4px_rgba(0,0,0,0.15)]">
          <Menu className="w-5 h-5 text-[#333] shrink-0" aria-hidden />
          <img src={govbrLogo} alt="gov.br" className="h-[28px] w-auto shrink-0" />
          <span className="ml-auto text-[14px] text-[#333] uppercase truncate max-w-[165px]">{session.full_name}</span>
          <button type="button" onClick={() => navigate("/inicio")}
            className="shrink-0 rounded-full bg-primary text-primary-foreground text-[13px] px-5 py-1">sair</button>
        </header>

        <div ref={sentinel} aria-hidden />
        <section className="bg-[#f8f8f8] border-b border-[#ccc] px-3 pt-5 pb-3">
          <h1 className="text-center text-[28px] text-[#1351b4] leading-tight">Assinar arquivo</h1>
          <div className="mt-5"><Stepper step={step} /></div>
        </section>

        {stuck && (
          <div className="fixed top-0 inset-x-app z-30 pt-safe bg-white">
            <div className="mx-auto max-w-[520px] bg-white px-3 pt-3 pb-2 shadow-[0_6px_10px_rgba(0,0,0,0.35)]"><Stepper step={step} compact /></div>
          </div>
        )}

        <main className="px-3 pt-5 pb-10">
          {phase === "pick" && (
            <>
              <input ref={fileInput} type="file" className="hidden" onChange={onPick} aria-label="Arquivo"
                accept={ALLOWED_EXTENSIONS.map((e) => `.${e}`).join(",")} />
              <button type="button" onClick={() => fileInput.current?.click()} disabled={loading}
                className="w-full bg-white shadow-[0_2px_8px_rgba(0,0,0,0.25)] rounded-sm py-[18px] flex items-center px-4 text-[17px] disabled:opacity-70">
                {loading
                  ? <Loader2 className="w-5 h-5 animate-spin text-[#168821]" />
                  : <span className="w-4 h-4 rounded-full bg-[#168821] flex items-center justify-center"><Plus className="w-3 h-3 text-white" strokeWidth={4} /></span>}
                <span className="flex-1 text-center pr-4">{loading ? "Carregando arquivo..." : "Escolher arquivo"}</span>
              </button>
              <p className="mt-4 text-[15.5px] leading-snug">
                Escolha apenas arquivos nas extensões .DOC ou .DOCX ou .ODT ou .JPG ou .PNG ou .PDF com até 10MB.
              </p>
              {error && <p role="alert" className="mt-4 text-[15px] text-[#e52207] font-semibold">{error}</p>}
              {done.length > 0 && (
                <div className="mt-6">
                  <p className="text-[15px] font-bold">Arquivos carregados ({done.length} de {MAX_FILES})</p>
                  <ul className="mt-2 space-y-2">
                    {done.map((d) => (
                      <li key={d.id} className="flex items-center gap-3">
                        <FileIcon ext={extensionOf(d.name)} />
                        <span className="flex-1 min-w-0 truncate text-[15px] text-[#1351b4]">{d.name}</span>
                        <span className="text-[13px] text-[#777] font-bold">{formatSize(d.size)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          )}

          {(phase === "review" || phase === "place") && current && (
            <>
              {phase === "review" && (
                <>
                  <div className="flex items-center gap-3">
                    <FileIcon ext={ext} />
                    <span className="flex-1 min-w-0 truncate text-[17px] text-[#1351b4]">{current.name}</span>
                    <span className="text-[15px] text-[#888] font-bold">{formatSize(current.size)}</span>
                  </div>
                  <p className="mt-5 text-[17px] leading-snug">
                    <strong>Verifique se o documento correto foi carregado</strong> e, em seguida, clique em "Avançar" para escolher o local da assinatura no documento.
                  </p>
                </>
              )}
              {phase === "place" && (
                <div className="flex items-start gap-3 rounded-sm bg-[#fdddb0] px-3 py-3 text-[17px] leading-snug">
                  <span className="mt-0.5 w-6 h-6 rounded-full bg-[#222] flex items-center justify-center shrink-0"><Lightbulb className="w-4 h-4 text-white" /></span>
                  <p><strong>Dica:</strong> Não é necessário assinar cada página. Apenas uma assinatura garante a integridade de todo o documento.</p>
                </div>
              )}

              <PdfViewer key={`${current.id}-${phase}`} bytes={current.bytes} className="mt-5 h-[460px]"
                placement={phase === "place" ? current.placement : null}
                onPlace={phase === "place" ? (p) => setPlacement(p) : undefined} />

              {phase === "place" && (
                <p className="mt-5 text-center text-[17px]"><strong>Toque no documento</strong> para reposicionar a assinatura.</p>
              )}
              {error && <p role="alert" className="mt-4 text-center text-[15px] text-[#e52207] font-semibold">{error}</p>}

              <div className="mt-6 flex items-center justify-between gap-4">
                <button type="button" disabled={signing}
                  onClick={() => (phase === "place" ? setPhase("review") : (setCurrent(null), setError(""), setPhase("pick")))}
                  className="h-[46px] px-9 rounded-full border-2 border-primary bg-white text-primary text-[18px] font-medium">Voltar</button>
                {phase === "review" ? (
                  <button type="button" onClick={goPlace}
                    className="h-[46px] px-9 rounded-full bg-primary text-primary-foreground text-[18px] font-medium">Avançar</button>
                ) : (
                  <button type="button" disabled={signing} onClick={() => { setError(""); setModal(true); }}
                    className="h-[46px] px-9 rounded-full bg-primary text-primary-foreground text-[18px] font-medium disabled:opacity-70 inline-flex items-center gap-2">
                    {signing && <Loader2 className="w-4 h-4 animate-spin" />}Assinar
                  </button>
                )}
              </div>
            </>
          )}

          {phase === "result" && (
            <>
              <p className="font-bold text-[17px]">ATENÇÃO:</p>
              <ol className="mt-4 list-decimal pl-6 space-y-2 text-[17px] leading-snug">
                <li>Verifique as assinaturas em <span className="text-[#1351b4]">validar.iti.gov.br</span></li>
                <li>O arquivo não ficará gravado na base de dados.</li>
                <li>Para mais informações, acesse <span className="text-[#1351b4]">a página da assinatura eletrônica</span></li>
              </ol>
              <ul className="mt-6 space-y-5">
                {signed.map((d) => (
                  <li key={d.name}>
                    <div className="flex items-center gap-3">
                      <FileIcon ext="pdf" />
                      <button type="button" onClick={() => setViewing(d)} className="flex-1 min-w-0 truncate text-left text-[17px] text-[#1351b4]">{d.name}</button>
                    </div>
                    <button type="button" onClick={() => download(d)}
                      className="mt-2 ml-auto flex items-center gap-2 text-[16px] text-[#1351b4]">
                      Baixar arquivo assinado <Download className="w-5 h-5" />
                    </button>
                  </li>
                ))}
              </ul>
              {signed.length > 1 && (
                <button type="button" onClick={() => void downloadAll()}
                  className="mt-4 ml-auto flex items-center gap-2 text-[16px] text-[#1351b4]">
                  Baixar todos (.zip) <Download className="w-5 h-5" />
                </button>
              )}
              <button type="button" onClick={restart}
                className="mt-8 w-full h-[46px] rounded-full border-2 border-primary bg-white text-primary text-[18px] font-medium">
                Retornar ao Início
              </button>
            </>
          )}
        </main>

        <span aria-hidden className="pointer-events-none fixed right-[calc(max(0px,50%_-_var(--app-width)/2)_+_10px)] top-[55%] z-20 w-11 h-11 rounded-lg bg-[#1a5fe0] flex items-center justify-center cursor-default select-none">
          <Hand className="w-5 h-5 text-white -mr-1.5 -rotate-12" /><Hand className="w-5 h-5 text-white -ml-1.5 rotate-12" />
        </span>
      </div>

      {modal && (
        <div className="fixed inset-y-0 inset-x-app z-40 bg-black/55 flex items-center justify-center px-5" role="dialog" aria-modal="true" aria-label="Assinar documentos">
          <div className="relative w-full max-w-[400px] bg-white rounded-3xl px-6 pt-10 pb-5">
            <span className="absolute -top-6 left-1/2 -translate-x-1/2 w-12 h-12 rounded-full bg-[#ffc107] flex items-center justify-center text-white text-[30px] font-extrabold">!</span>
            <p className="text-[18px] leading-snug">Você pode carregar <strong>até cinco documentos</strong> e assiná-los todos de uma vez!</p>
            <p className="mt-4 text-[18px]">O que deseja fazer?</p>
            <button type="button" onClick={loadAnother} disabled={limitReached}
              className="mt-5 w-full h-[46px] rounded-full bg-primary text-primary-foreground text-[18px] disabled:opacity-50">Carregar outro documento</button>
            {limitReached && <p className="mt-2 text-center text-[13px] text-[#777]">Limite de cinco documentos atingido.</p>}
            <button type="button" onClick={() => void signAll()}
              className="mt-3 w-full h-[46px] rounded-full border-2 border-primary bg-white text-primary text-[18px]">Assinar</button>
            <button type="button" onClick={() => setModal(false)} className="mt-4 block mx-auto text-primary text-[18px]">Fechar</button>
          </div>
        </div>
      )}

      {viewing && (
        <div className="fixed inset-y-0 inset-x-app z-50 bg-white flex flex-col pt-safe">
          <div className="flex items-center justify-between px-3 py-2 border-b border-[#ddd] bg-white">
            <span className="truncate text-[15px] text-[#222]">{viewing.name}</span>
            <button type="button" onClick={() => setViewing(null)} aria-label="Fechar documento" className="w-9 h-9 flex items-center justify-center"><X className="w-6 h-6" /></button>
          </div>
          <PdfViewer bytes={viewing.bytes} variant="plain" className="flex-1 min-h-0" />
          <div className="border-t border-[#ddd] bg-white px-3 py-3">
            <button type="button" onClick={() => download(viewing)}
              className="w-full h-[46px] rounded-full bg-primary text-primary-foreground text-[17px] inline-flex items-center justify-center gap-2">
              <Download className="w-5 h-5" /> Baixar arquivo assinado
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default Signer;
