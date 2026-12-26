import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect } from "react";
import { BrowserRouter, Routes, Route, useLocation } from "react-router-dom";
import Splash from "./pages/Splash";
import Login from "./pages/Login";
import DocumentViewer from "./pages/DocumentViewer";
import AdminLogin from "./pages/AdminLogin";
import AdminDashboard from "./pages/AdminDashboard";
import Home from "./pages/Home";
import Wallet from "./pages/Wallet";
import Dados from "./pages/Dados";
import MenuPage from "./pages/MenuPage";
import QrScanner from "./pages/QrScanner";
import FaceRecognition from "./pages/FaceRecognition";
import Signer from "./pages/Signer";
import NotFound from "./pages/NotFound";
import PhoneFrame from "./components/PhoneFrame";

const queryClient = new QueryClient();

const ScrollToTop = () => {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return null;
};

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <ScrollToTop />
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
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
