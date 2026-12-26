import { Outlet } from "react-router-dom";

/**
 * Keeps the end-user screens at phone width. On a computer the app sits in the
 * middle with gray side borders instead of stretching across the screen.
 */
const PhoneFrame = () => (
  <div className="min-h-[100dvh] bg-[#dfe3e8]">
    <div className="relative mx-auto w-full max-w-[var(--app-width)] min-h-[100dvh] bg-white overflow-x-clip md:shadow-[0_0_24px_rgba(0,0,0,0.14)]">
      <Outlet />
    </div>
  </div>
);

export default PhoneFrame;
