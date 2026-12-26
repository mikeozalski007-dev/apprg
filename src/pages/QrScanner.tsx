import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { CameraOff, X } from "lucide-react";

type CameraState = "starting" | "ready" | "denied" | "unavailable";

/** QR Code reader screen: opens the camera and shows the viewfinder. It does not read any code. */
const QrScanner = () => {
  const navigate = useNavigate();
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [state, setState] = useState<CameraState>("starting");

  const stop = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }, []);

  const start = useCallback(async () => {
    stop();
    setState("starting");
    if (!navigator.mediaDevices?.getUserMedia) { setState("unavailable"); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false,
      });
      streamRef.current = stream;
      const video = videoRef.current;
      if (!video) { stop(); return; }
      video.srcObject = stream;
      await video.play().catch(() => undefined);
      setState("ready");
    } catch (err) {
      const name = (err as DOMException)?.name;
      setState(name === "NotAllowedError" || name === "SecurityError" ? "denied" : "unavailable");
    }
  }, [stop]);

  useEffect(() => {
    start();
    return stop;
  }, [start, stop]);

  const close = () => {
    stop();
    if (window.history.length > 1) navigate(-1);
    else navigate("/inicio", { replace: true });
  };

  return (
    <div className="fixed inset-y-0 inset-x-app bg-black text-white flex flex-col z-50">
      <video ref={videoRef} playsInline muted autoPlay
        className={`absolute inset-0 w-full h-full object-cover ${state === "ready" ? "opacity-100" : "opacity-0"}`} />

      <header className="relative z-10 flex items-center px-4 py-4 bg-gradient-to-b from-black/70 to-transparent"
        style={{ paddingTop: "max(1rem, env(safe-area-inset-top))" }}>
        <button type="button" onClick={close} aria-label="Fechar" className="w-10 h-10 rounded-full bg-black/40 flex items-center justify-center">
          <X className="w-6 h-6" />
        </button>
        <h1 className="flex-1 text-center text-[16px] font-medium pr-10">Ler QR Code</h1>
      </header>

      {state === "ready" || state === "starting" ? (
        <div className="relative z-10 flex-1 flex flex-col items-center justify-center px-8">
          <div className="relative w-[70vw] max-w-[300px] aspect-square">
            {["top-0 left-0 border-t-4 border-l-4 rounded-tl-2xl", "top-0 right-0 border-t-4 border-r-4 rounded-tr-2xl",
              "bottom-0 left-0 border-b-4 border-l-4 rounded-bl-2xl", "bottom-0 right-0 border-b-4 border-r-4 rounded-br-2xl"].map((c) => (
              <span key={c} className={`absolute w-10 h-10 border-white ${c}`} />
            ))}
          </div>
          <p className="mt-8 text-center text-[15px] drop-shadow">
            {state === "starting" ? "Abrindo a câmera..." : "Aponte a câmera para o QR Code"}
          </p>
        </div>
      ) : (
        <div className="relative z-10 flex-1 flex flex-col items-center justify-center px-8 text-center gap-4">
          <CameraOff className="w-14 h-14 text-white/80" />
          <p className="text-[16px] font-medium">
            {state === "denied" ? "Permita o acesso à câmera para ler o QR Code." : "Não foi possível abrir a câmera neste aparelho."}
          </p>
          <button type="button" onClick={start} className="rounded-full bg-primary text-primary-foreground px-8 py-3 text-[14px] font-semibold">
            Tentar novamente
          </button>
        </div>
      )}
    </div>
  );
};

export default QrScanner;
