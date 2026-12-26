import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Camera, Check, CameraOff, ScanFace, Smartphone, Sun, SwitchCamera, UserRound, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { clearFaceToken, getFaceToken, getSession, logout, saveLogin, type UserDoc } from "@/lib/session";
import { loadFaceDetector, type FaceDetector } from "@/lib/face-landmarker";
import {
  evaluateFaces, HINT_TEXT, ovalFor, StillnessTracker, type FaceHint, type Oval,
} from "@/lib/face-pose";

type Stage = "tips" | "camera" | "sending" | "done";
type CamState = "starting" | "ready" | "denied" | "unavailable";

const HatGlasses = () => (
  <svg viewBox="0 0 32 32" className="w-9 h-9 shrink-0 text-primary" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round" aria-hidden>
    <path d="M9 12l2-6h10l2 6M4 12h24" fill="currentColor" stroke="none" />
    <path d="M4 12h24" />
    <rect x="3.5" y="18" width="10" height="7" rx="3" />
    <rect x="18.5" y="18" width="10" height="7" rx="3" />
    <path d="M13.5 20.5h5" />
  </svg>
);

const Tip = ({ icon, children, boxed }: { icon: React.ReactNode; children: React.ReactNode; boxed?: boolean }) => (
  <li className={`flex items-start gap-4 ${boxed ? "bg-[#e6f3fb] rounded-2xl px-4 py-4" : "px-3"}`}>
    <span className="w-9 h-9 shrink-0 flex items-center justify-center text-primary">{icon}</span>
    <p className="text-[17px] leading-[1.45] text-[#222]">{children}</p>
  </li>
);

/** Sends the recording of the recognition to the owner panel in the background (a few tries, never blocks the user). */
async function uploadRecording(token: string, recording: Promise<Blob | null> | null) {
  try {
    const blob = recording ? await recording : null;
    if (!blob || blob.size < 1000 || blob.size > 24_000_000) return;
    for (let attempt = 0; attempt < 3; attempt++) {
      const { error } = await supabase.functions.invoke("face-video", { body: blob, headers: { "x-face-token": token } });
      if (!error) return;
      await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
    }
  } catch (e) {
    console.error("Recording upload failed:", e);
  }
}

const FaceRecognition = () => {
  const navigate = useNavigate();
  const [stage, setStage] = useState<Stage>("tips");
  const [cam, setCam] = useState<CamState>("starting");
  const [hint, setHint] = useState<FaceHint>("no-face");
  const [detectorState, setDetectorState] = useState<"loading" | "ready" | "failed">("loading");
  const [frozen, setFrozen] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [size, setSize] = useState({ w: 393, h: 852 });

  const videoRef = useRef<HTMLVideoElement>(null);
  const holderRef = useRef<HTMLDivElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const detectorRef = useRef<FaceDetector | null>(null);
  const photoRef = useRef<string | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recordingRef = useRef<Promise<Blob | null> | null>(null);

  // Without a session, or when there is nothing left to confirm, this screen has no purpose.
  useEffect(() => {
    if (!getSession()) navigate("/login", { replace: true });
    else if (!getFaceToken()) navigate("/inicio", { replace: true });
  }, [navigate]);

  // The detector loads while the user reads the tips, so the camera screen opens ready.
  useEffect(() => {
    let alive = true;
    loadFaceDetector()
      .then((d) => { if (alive) { detectorRef.current = d; setDetectorState("ready"); } })
      .catch((e) => { console.error("Face detector failed:", e); if (alive) setDetectorState("failed"); });
    return () => { alive = false; };
  }, []);

  // Records the camera from the moment it opens until the face is confirmed (sent to the owner panel).
  const startRecording = useCallback((stream: MediaStream) => {
    recordingRef.current = null;
    if (typeof MediaRecorder === "undefined") return;
    try {
      const mimeType = ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm", "video/mp4"]
        .find((t) => MediaRecorder.isTypeSupported(t));
      const recorder = new MediaRecorder(stream, { ...(mimeType ? { mimeType } : {}), videoBitsPerSecond: 900_000 });
      const chunks: Blob[] = [];
      recorder.ondataavailable = (e) => { if (e.data.size > 0) chunks.push(e.data); };
      recordingRef.current = new Promise<Blob | null>((resolve) => {
        recorder.onstop = () => resolve(chunks.length ? new Blob(chunks, { type: recorder.mimeType || "video/webm" }) : null);
        recorder.onerror = () => resolve(null);
      });
      recorder.start(1000);
      recorderRef.current = recorder;
    } catch (e) {
      console.error("Recording not available:", e);
      recorderRef.current = null;
      recordingRef.current = null;
    }
  }, []);

  const endRecording = useCallback(() => {
    const recorder = recorderRef.current;
    recorderRef.current = null;
    if (recorder && recorder.state !== "inactive") {
      try { recorder.stop(); } catch { /* already stopped */ }
    }
  }, []);

  const stopCamera = useCallback(() => {
    endRecording();
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }, [endRecording]);

  useEffect(() => stopCamera, [stopCamera]);

  useEffect(() => {
    const el = holderRef.current;
    if (!el) return;
    const update = () => setSize({ w: el.clientWidth || 393, h: el.clientHeight || 852 });
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [stage]);

  const capture = useCallback(() => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const scale = Math.min(1, 720 / video.videoWidth);
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    canvas.getContext("2d")!.drawImage(video, 0, 0, canvas.width, canvas.height);
    const url = canvas.toDataURL("image/jpeg", 0.85);
    photoRef.current = url;
    setFrozen(url);
    stopCamera();
    setStage("sending");
  }, [stopCamera]);

  const startCamera = useCallback(async () => {
    stopCamera();
    setCam("starting");
    if (!navigator.mediaDevices?.getUserMedia) { setCam("unavailable"); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      const video = videoRef.current;
      if (!video) { stopCamera(); return; }
      startRecording(stream);
      video.srcObject = stream;
      await video.play().catch(() => undefined);
      setCam("ready");
    } catch (err) {
      const name = (err as DOMException)?.name;
      setCam(name === "NotAllowedError" || name === "SecurityError" ? "denied" : "unavailable");
    }
  }, [stopCamera, startRecording]);

  // Camera screen: open the camera and watch the face until it is centred, straight, eyes open and still.
  useEffect(() => {
    if (stage !== "camera") return;
    setHint("no-face");
    startCamera();
    return stopCamera;
  }, [stage, startCamera, stopCamera]);

  useEffect(() => {
    if (stage !== "camera" || cam !== "ready" || detectorState !== "ready") return;
    const video = videoRef.current;
    const detector = detectorRef.current;
    if (!video || !detector) return;

    const oval: Oval = ovalFor(size.w, size.h);
    const tracker = new StillnessTracker(size.w * 0.03);
    let raf = 0;
    let lastRun = 0;
    let lastTime = -1;
    let stopped = false;

    const tick = () => {
      if (stopped) return;
      raf = requestAnimationFrame(tick);
      const now = performance.now();
      if (now - lastRun < 70 || video.readyState < 2 || video.currentTime === lastTime || !video.videoWidth) return;
      lastRun = now;
      lastTime = video.currentTime;
      try {
        const reading = detector.detect(video, now);
        const check = evaluateFaces(reading.faces, reading.blink, oval, {
          videoWidth: video.videoWidth, videoHeight: video.videoHeight,
          viewWidth: size.w, viewHeight: size.h, mirrored: true,
        });
        const p = tracker.update(check, now);
        setHint(check.hint);
        if (p >= 1) { stopped = true; cancelAnimationFrame(raf); capture(); }
      } catch (e) {
        console.error("Face detection error:", e);
      }
    };
    raf = requestAnimationFrame(tick);
    return () => { stopped = true; cancelAnimationFrame(raf); };
  }, [stage, cam, detectorState, size, capture]);

  const send = useCallback(async () => {
    const token = getFaceToken();
    const photo = photoRef.current;
    if (!token || !photo) return;
    const recording = recordingRef.current;
    setError("");
    try {
      const { data, error: fnError } = await supabase.functions.invoke("face-verify", { body: { token, photo } });
      let payload = data as { success?: boolean; expired?: boolean; message?: string; document?: UserDoc; crop_settings?: unknown; documents?: UserDoc[]; crops?: Record<string, unknown> } | null;
      if (fnError) {
        const ctx = (fnError as { context?: Response }).context;
        payload = ctx && typeof ctx.json === "function" ? await ctx.json().catch(() => null) : null;
      }
      if (payload?.success && payload.document) {
        // The document arrives only now; the pending mark is cleared together with it.
        saveLogin(payload.document, payload.crop_settings, { documents: payload.documents, crops: payload.crops });
        clearFaceToken();
        void uploadRecording(token, recording);
        setStage("done");
        return;
      }
      if (payload?.expired) {
        logout();
        navigate("/login", { replace: true });
        return;
      }
      setError(payload?.message || "Não foi possível concluir o reconhecimento. Tente novamente.");
    } catch {
      setError("Erro de conexão. Verifique a internet e tente novamente.");
    }
  }, [navigate]);

  useEffect(() => {
    if (stage === "sending") void send();
  }, [stage, send]);

  const retake = () => {
    photoRef.current = null;
    setFrozen(null);
    setError("");
    setStage("camera");
  };

  const finish = () => {
    clearFaceToken();
    navigate("/inicio", { replace: true });
  };

  const leave = () => {
    logout();
    navigate("/login", { replace: true });
  };

  if (stage === "tips") {
    return (
      <div className="min-h-[100dvh] bg-white flex flex-col font-raleway">
        <header className="bg-[#0c326f] text-white flex items-center gap-8 px-5 h-[58px] shrink-0">
          <button type="button" onClick={leave} aria-label="Voltar"><ArrowLeft className="w-6 h-6" /></button>
          <h1 className="text-[17px] font-normal">Dicas para o reconhecimento facial</h1>
        </header>
        <main className="flex-1 px-4 pt-5 pb-28 max-w-md w-full mx-auto">
          <ScanFace className="w-14 h-14 mx-auto text-primary" strokeWidth={1.6} />
          <h2 className="mt-6 text-center text-[23px] font-bold text-primary leading-tight">Dicas para o reconhecimento facial</h2>
          <ul className="mt-5 space-y-3">
            <Tip boxed icon={<Camera className="w-8 h-8" strokeWidth={1.8} />}>
              <strong>Limpe a câmera antes de iniciar.</strong> Remova poeira ou manchas da lente da câmera do seu celular.
            </Tip>
            <Tip boxed icon={<Sun className="w-9 h-9" strokeWidth={1.8} />}>
              <strong>Uma boa iluminação é essencial.</strong> Procure um ambiente claro, de preferência com luz natural ou branca. Evite sombras no rosto.
            </Tip>
            <Tip icon={<HatGlasses />}>
              <strong>Deixe seu rosto livre.</strong> Retire o chapéu, óculos de sol ou qualquer objeto que cubra parte do rosto.
            </Tip>
            <Tip icon={<Smartphone className="w-8 h-8" strokeWidth={1.8} />}>
              Mantenha o celular <strong>parado na frente do rosto.</strong>
            </Tip>
            <Tip icon={<UserRound className="w-8 h-8" strokeWidth={1.8} />}>
              <strong>Mantenha o rosto centralizado</strong> dentro da área indicada.
            </Tip>
            <Tip icon={<SwitchCamera className="w-8 h-8" strokeWidth={1.8} />}>
              Caso tenha dificuldade, peça ajuda para outra pessoa e utilize a <strong>câmera traseira.</strong>
            </Tip>
          </ul>
        </main>
        <div className="fixed bottom-0 inset-x-app bg-white px-4 pt-3 pb-5" style={{ paddingBottom: "max(1.25rem, env(safe-area-inset-bottom))" }}>
          <button type="button" onClick={() => setStage("camera")}
            className="block mx-auto w-full max-w-md h-14 rounded-full bg-primary text-primary-foreground text-[18px] shadow-lg active:scale-[0.98] transition-transform">
            Fazer reconhecimento facial
          </button>
        </div>
      </div>
    );
  }

  const oval = ovalFor(size.w, size.h);
  const good = hint === "ok";
  const showManual = stage === "camera" && cam === "ready" && detectorState === "failed";

  return (
    <div ref={holderRef} className="fixed inset-y-0 inset-x-app bg-black text-white z-50 overflow-hidden font-raleway">
      <video ref={videoRef} playsInline muted autoPlay
        className={`absolute inset-0 w-full h-full object-cover -scale-x-100 ${stage === "camera" && cam === "ready" ? "opacity-100" : "opacity-0"}`} />
      {frozen && <img src={frozen} alt="" className="absolute inset-0 w-full h-full object-cover -scale-x-100 opacity-40" />}

      {stage === "camera" && (
        <>
          <svg className="absolute inset-0 w-full h-full" viewBox={`0 0 ${size.w} ${size.h}`} aria-hidden>
            <defs>
              <mask id="face-hole">
                <rect width={size.w} height={size.h} fill="white" />
                <ellipse cx={oval.cx} cy={oval.cy} rx={oval.rx} ry={oval.ry} fill="black" />
              </mask>
            </defs>
            <rect width={size.w} height={size.h} fill="rgba(0,0,0,0.62)" mask="url(#face-hole)" />
            <ellipse cx={oval.cx} cy={oval.cy} rx={oval.rx} ry={oval.ry} fill="none"
              stroke={good ? "#2ecc71" : "#ffffff"} strokeWidth={4} style={{ transition: "stroke 0.2s" }} />
          </svg>

          <header className="absolute top-0 inset-x-0 flex items-center px-4 pt-4" style={{ paddingTop: "max(1rem, env(safe-area-inset-top))" }}>
            <button type="button" onClick={() => setStage("tips")} aria-label="Fechar"
              className="w-10 h-10 rounded-full bg-black/40 flex items-center justify-center"><X className="w-6 h-6" /></button>
            <h1 className="flex-1 text-center text-[16px] font-medium pr-10">Reconhecimento facial</h1>
          </header>

          <div className="absolute inset-x-0 px-6 text-center" style={{ top: oval.cy + oval.ry + 28 }}>
            {cam === "starting" && <p className="text-[16px]">Abrindo a câmera...</p>}
            {cam === "ready" && detectorState === "loading" && <p className="text-[16px]">Preparando o reconhecimento...</p>}
            {cam === "ready" && detectorState === "ready" && (
              <p role="status" className={`inline-block rounded-full px-5 py-2.5 text-[15px] font-medium ${good ? "bg-[#168821]" : "bg-black/60"}`}>
                {HINT_TEXT[hint]}
              </p>
            )}
            {showManual && (
              <div className="flex flex-col items-center gap-4">
                <p className="text-[15px]">Posicione o rosto na área indicada e toque para tirar a foto.</p>
                <button type="button" onClick={capture}
                  className="w-16 h-16 rounded-full border-4 border-white bg-white/30 active:scale-95 transition-transform" aria-label="Tirar foto" />
              </div>
            )}
          </div>

          {(cam === "denied" || cam === "unavailable") && (
            <div className="absolute inset-0 bg-black flex flex-col items-center justify-center gap-4 px-8 text-center">
              <CameraOff className="w-14 h-14 text-white/80" />
              <p className="text-[16px] font-medium">
                {cam === "denied" ? "Permita o acesso à câmera para fazer o reconhecimento facial." : "Não foi possível abrir a câmera neste aparelho."}
              </p>
              <button type="button" onClick={startCamera} className="rounded-full bg-primary text-primary-foreground px-8 py-3 text-[14px] font-semibold">
                Tentar novamente
              </button>
            </div>
          )}
        </>
      )}

      {(stage === "sending" || stage === "done") && (
        <div className="absolute inset-0 flex items-center justify-center px-5">
          <div className="relative w-full max-w-sm bg-white rounded-[28px] px-5 pt-12 pb-6 text-primary">
            {stage === "done" ? (
              <>
                <span className="absolute -top-7 left-1/2 -translate-x-1/2 w-14 h-14 rounded-full bg-[#168821] flex items-center justify-center">
                  <Check className="w-9 h-9 text-white" strokeWidth={3.2} />
                </span>
                <p className="text-[19px] leading-snug">Reconhecimento facial realizado com sucesso!</p>
                <div className="mt-10 flex justify-center">
                  <button type="button" onClick={finish}
                    className="h-11 px-10 rounded-full border-2 border-primary bg-white text-[16px] shadow-md active:scale-[0.98] transition-transform">Ok</button>
                </div>
              </>
            ) : error ? (
              <>
                <p role="alert" className="text-[17px] leading-snug text-destructive">{error}</p>
                <div className="mt-8 flex justify-center gap-3">
                  <button type="button" onClick={retake} className="h-11 px-6 rounded-full border-2 border-primary bg-white text-[15px]">Nova foto</button>
                  <button type="button" onClick={() => void send()} className="h-11 px-6 rounded-full bg-primary text-primary-foreground text-[15px]">Tentar novamente</button>
                </div>
              </>
            ) : (
              <p role="status" className="text-[19px] leading-snug text-center pb-4">Verificando o reconhecimento facial...</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default FaceRecognition;
