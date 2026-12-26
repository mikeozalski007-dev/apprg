import { Outlet } from "react-router-dom";

/**
 * Keeps the end-user screens at phone width. On computers the whole app already runs
 * inside a phone-sized window (see DesktopPhone), so this only guards odd widths.
 */
const PhoneFrame = () => (
  <div className="min-h-[100dvh] bg-white">
    <div className="relative mx-auto w-full max-w-[var(--app-width)] min-h-[100dvh] bg-white overflow-x-clip">
      <Outlet />
    </div>
  </div>
);

export default PhoneFrame;
