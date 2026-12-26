import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Suspense, lazy, useEffect, useState } from "react";
import { BrowserRouter, Routes, Route, useLocation } from "react-router-dom";
import Splash from "./pages/Splash";
import Login from "./pages/Login";
import Home from "./pages/Home";
import Wallet from "./pages/Wallet";
import Dados from "./pages/Dados";
import MenuPage from "./pages/MenuPage";
import NotFound from "./pages/NotFound";
import PhoneFrame from "./components/PhoneFrame";
import DesktopPhone, { isInsidePhoneFrame } from "./components/DesktopPhone";

// Heavy screens (PDF, camera, owner panel) load in separate files and are fetched in the
// background right after the first screen, so the app opens fast and navigation stays instant.
const loaders = {
  DocumentViewer: () => import("./pages/DocumentViewer"),
  AdminLogin: () => import("./pages/AdminLogin"),
  AdminDashboard: () => import("./pages/AdminDashboard"),
  QrScanner: () => import("./pages/QrScanner"),
  FaceRecognition: () => import("./pages/FaceRecognition"),
  Signer: () => import("./pages/Signer"),
};
const DocumentViewer = lazy(loaders.DocumentViewer);
const AdminLogin = lazy(loaders.AdminLogin);
const AdminDashboard = lazy(loaders.AdminDashboard);
const QrScanner = lazy(loaders.QrScanner);
const FaceRecognition = lazy(loaders.FaceRecognition);
const Signer = lazy(loaders.Signer);

const prefetchScreens = () => Object.values(loaders).forEach((load) => { load().catch(() => undefined); });

const queryClient = new QueryClient();

const WIDE_QUERY = "(min-width: 600px)";

/** Phone-sized on computers (except the owner panel); the plain app on phones and inside the phone window. */
const AppShell = () => {
  const { pathname, search } = useLocation();
  const framed = isInsidePhoneFrame();
  const [wide, setWide] = useState(() => window.matchMedia(WIDE_QUERY).matches);

  useEffect(() => {
    const mq = window.matchMedia(WIDE_QUERY);
    // The outer page does not follow the inner navigation, so start again when the size class changes.
    const onChange = () => { if (!framed && !window.location.pathname.startsWith("/admin")) window.location.reload(); else setWide(mq.matches); };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [framed]);

  useEffect(() => {
    window.scrollTo(0, 0);
    if (!framed) return;
    // Keep the address bar of the outer page on the screen the user is seeing.
    try { window.parent.history.replaceState(null, "", pathname + search); } catch { /* different origin */ }
  }, [pathname, search, framed]);

  useEffect(() => {
    const w = window as Window & { requestIdleCallback?: (cb: () => void) => number };
    const id = w.requestIdleCallback ? w.requestIdleCallback(prefetchScreens) : window.setTimeout(prefetchScreens, 1200);
    return () => { if (!w.requestIdleCallback) window.clearTimeout(id); };
  }, []);

  if (wide && !framed && !pathname.startsWith("/admin")) return <DesktopPhone />;

  return (
    <Suspense fallback={<div className="min-h-screen bg-background" />}>
    <Routes>
      <Route element={<PhoneFrame />}>
        <Route path="/" element={<Splash />} />
        <Route path="/login" element={<Login />} />
        <Route path="/inicio" element={<Home />} />
        <Route path="/carteira" element={<Wallet />} />
        <Route path="/dados" element={<Dados />} />
        <Route path="/menu" element={<MenuPage />} />
        <Route path="/leitor-qr" element={<QrScanner />} />
        <Route path="/reconhecimento-facial" element={<FaceRecognition />} />
        <Route path="/assinar" element={<Signer />} />
        <Route path="/documento" element={<DocumentViewer />} />
      </Route>
      <Route path="/admin" element={<AdminLogin />} />
      <Route path="/admin/dashboard" element={<AdminDashboard />} />
      <Route path="*" element={<NotFound />} />
    </Routes>
    </Suspense>
  );
};

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <AppShell />
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
