import { useEffect, useState } from "react";

/** Name of the inner window that runs the app at phone size on computers. */
export const PHONE_FRAME_NAME = "govbr-phone";
export const isInsidePhoneFrame = () => window.name === PHONE_FRAME_NAME;

const PHONE_WIDTH = 430;
const PHONE_MAX_HEIGHT = 932;
const PHONE_MIN_HEIGHT = 600;
const MAX_SCALE = 1.6;

/**
 * On a computer the app runs inside a phone-sized window: the screens see exactly a phone
 * (same width, same height rules), so nothing is stretched or cut. The phone is enlarged
 * as a whole, keeping its proportions, when the browser window is taller than a phone.
 */
const DesktopPhone = () => {
  const [src] = useState(() => window.location.pathname + window.location.search + window.location.hash);
  const [vh, setVh] = useState(() => window.innerHeight);

  useEffect(() => {
    const onResize = () => setVh(window.innerHeight);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const height = Math.max(PHONE_MIN_HEIGHT, Math.min(vh, PHONE_MAX_HEIGHT));
  const scale = Math.min(vh / height, MAX_SCALE);

  return (
    <div className="fixed inset-0 bg-white flex items-center justify-center overflow-hidden">
      <div className="relative bg-white shadow-[0_0_28px_rgba(0,0,0,0.16)]" style={{ width: PHONE_WIDTH * scale, height: height * scale }}>
        <iframe name={PHONE_FRAME_NAME} title="gov.br" src={src}
          allow="camera; microphone; clipboard-write; web-share; fullscreen"
          className="absolute top-0 left-0 border-0 bg-white"
          style={{ width: PHONE_WIDTH, height, transform: `scale(${scale})`, transformOrigin: "0 0" }} />
      </div>
    </div>
  );
};

export default DesktopPhone;
