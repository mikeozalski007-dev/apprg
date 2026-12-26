import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { LogOut, Settings, FileText, Users, UserCog, Key, Copy, Eye, EyeOff, RefreshCw, Loader2, Plus, Upload, ScanFace, Ban, CheckCircle2, Download, Video, Trash2 } from "lucide-react";
import CropOverlayEditor from "@/components/CropOverlayEditor";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { downloadBlob } from "@/lib/download";

interface CropSettings {
  id: string;
  front_x: number; front_y: number; front_width: number; front_height: number;
  back_x: number; back_y: number; back_width: number; back_height: number;
  qr_x: number; qr_y: number; qr_width: number; qr_height: number;
  extra_x: number; extra_y: number; extra_width: number; extra_height: number;
}

interface RGDoc {
  id: string; cpf: string; full_name: string; expires_at: string; created_at: string;
  password?: string; original_pdf_url?: string; document_type?: "rg" | "cnh";
}

interface ApiKey {
  id: string; api_key: string; name: string; is_active: boolean; created_at: string;
}

type Section = "api" | "crop" | "documents" | "faces" | "add" | "profile";

interface FaceItem {
  id: string; document_type: "rg" | "cnh"; cpf: string; full_name: string | null;
  status: "approved" | "rejected"; created_at: string; reviewed_at: string | null; photo_url: string | null; video_url: string | null;
}
type DocFilter = "all" | "rg" | "cnh";
type CropTab = "rg" | "cnh";

const DEFAULT_CROP = {
  front_x: 5, front_y: 5, front_width: 40, front_height: 45,
  back_x: 55, back_y: 5, back_width: 40, back_height: 45,
  qr_x: 5, qr_y: 55, qr_width: 20, qr_height: 20,
  extra_x: 0, extra_y: 0, extra_width: 0, extra_height: 0,
};

const AdminDashboard = () => {
  const [activeSection, setActiveSection] = useState<Section>("api");
  const [cropTab, setCropTab] = useState<CropTab>("rg");
  const [docFilter, setDocFilter] = useState<DocFilter>("all");
  const [cropSettingsRg, setCropSettingsRg] = useState<CropSettings | null>(null);
  const [cropSettingsCnh, setCropSettingsCnh] = useState<CropSettings | null>(null);
  const [documents, setDocuments] = useState<RGDoc[]>([]);
  const [apiKeys, setApiKeys] = useState<ApiKey[]>([]);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [adminEmail, setAdminEmail] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordMessage, setPasswordMessage] = useState("");
  const [changingPassword, setChangingPassword] = useState(false);
  const [showApiKey, setShowApiKey] = useState(false);
  const [copiedKey, setCopiedKey] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingDocuments, setLoadingDocuments] = useState(false);
  const [documentsError, setDocumentsError] = useState("");
  const [authChecked, setAuthChecked] = useState(false);
  const [faces, setFaces] = useState<FaceItem[]>([]);
  const [facesTotal, setFacesTotal] = useState(0);
  const [loadingFaces, setLoadingFaces] = useState(false);
  const [facesError, setFacesError] = useState("");
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [viewFace, setViewFace] = useState<FaceItem | null>(null);
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [faceToDelete, setFaceToDelete] = useState<FaceItem | null>(null);
  const [deletingFaceId, setDeletingFaceId] = useState<string | null>(null);

  // Manual add state
  const [addType, setAddType] = useState<"rg" | "cnh">("rg");
  const [addCpf, setAddCpf] = useState("");
  const [addFullName, setAddFullName] = useState("");
  const [addPassword, setAddPassword] = useState("");
  const [addBirth, setAddBirth] = useState("");
  const [addMother, setAddMother] = useState("");
  const [addPlace, setAddPlace] = useState("");
  const [addPdf, setAddPdf] = useState<File | null>(null);
  const [addPhoto, setAddPhoto] = useState<File | null>(null);
  const [adding, setAdding] = useState(false);
  const [addMessage, setAddMessage] = useState("");
  const [addResult, setAddResult] = useState<{ cpf: string; password: string; type: string } | null>(null);

  const navigate = useNavigate();

  const loadDocuments = useCallback(async () => {
    setLoadingDocuments(true);
    setDocumentsError("");

    const fetchDocuments = () => supabase.functions.invoke("admin-list-documents");

    try {
      let { data: docsData, error } = await fetchDocuments();

      if (error) {
        await new Promise((resolve) => setTimeout(resolve, 400));
        const retry = await fetchDocuments();
        docsData = retry.data;
        error = retry.error;
      }

      if (error) throw error;

      const payload = typeof docsData === "string"
        ? (() => { try { return JSON.parse(docsData) as { documents?: RGDoc[] }; } catch { return {}; } })()
        : (docsData as { documents?: RGDoc[] } | null);

      const docs = Array.isArray(payload?.documents) ? payload.documents : [];

      setDocuments(docs);
    } catch (err) {
      console.error("Load documents failed:", err);
      setDocumentsError("Não foi possível carregar os documentos agora.");
    } finally {
      setLoadingDocuments(false);
    }
  }, []);

  const loadFaces = useCallback(async (offset = 0) => {
    setLoadingFaces(true);
    setFacesError("");
    try {
      const { data, error } = await supabase.functions.invoke("admin-faces", { body: { action: "list", offset } });
      if (error) throw error;
      const payload = data as { items?: FaceItem[]; total?: number };
      const items = Array.isArray(payload?.items) ? payload.items : [];
      setFaces((prev) => (offset === 0 ? items : [...prev, ...items]));
      // an empty page means there is nothing more to fetch, whatever the count said
      setFacesTotal(items.length === 0 ? offset : (payload?.total ?? offset + items.length));
    } catch (err) {
      console.error("Load faces failed:", err);
      setFacesError("Não foi possível carregar os reconhecimentos faciais agora.");
    } finally {
      setLoadingFaces(false);
    }
  }, []);

  const reviewFace = async (id: string, status: "approved" | "rejected") => {
    setReviewingId(id);
    try {
      const { error } = await supabase.functions.invoke("admin-faces", { body: { action: "review", id, status } });
      if (error) throw error;
      setFaces((prev) => prev.map((f) => (f.id === id ? { ...f, status, reviewed_at: new Date().toISOString() } : f)));
    } catch (err) {
      console.error("Review face failed:", err);
      setFacesError("Não foi possível atualizar. Tente novamente.");
    } finally {
      setReviewingId(null);
    }
  };

  // Removes the record, the photo and the recording; the app asks for the face again on the next sign-in.
  const deleteFace = async (face: FaceItem) => {
    setDeletingFaceId(face.id);
    setFacesError("");
    try {
      const { error } = await supabase.functions.invoke("admin-faces", { body: { action: "delete", id: face.id } });
      if (error) throw error;
      setFaces((prev) => prev.filter((f) => f.id !== face.id));
      setFacesTotal((t) => Math.max(0, t - 1));
      setViewFace((v) => (v?.id === face.id ? null : v));
      setFaceToDelete(null);
    } catch (err) {
      console.error("Delete face failed:", err);
      setFacesError("Não foi possível excluir a facial. Tente novamente.");
      setFaceToDelete(null);
    } finally {
      setDeletingFaceId(null);
    }
  };

  useEffect(() => {
    if (authChecked && activeSection === "faces") void loadFaces(0);
  }, [authChecked, activeSection, loadFaces]);

  // The next pages load by themselves, so every photo ends up on screen without extra clicks.
  useEffect(() => {
    if (activeSection === "faces" && !loadingFaces && !facesError && faces.length > 0 && faces.length < facesTotal) {
      void loadFaces(faces.length);
    }
  }, [activeSection, loadingFaces, facesError, faces.length, facesTotal, loadFaces]);

  const downloadFaceVideo = async (f: FaceItem) => {
    if (!f.video_url) return;
    setDownloadingId(`v-${f.id}`);
    try {
      const res = await fetch(f.video_url);
      if (!res.ok) throw new Error(String(res.status));
      const blob = await res.blob();
      const ext = blob.type.includes("mp4") ? "mp4" : "webm";
      const safe = (f.full_name || "rosto").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 40);
      const day = new Date(f.created_at).toISOString().slice(0, 10);
      downloadBlob(blob, `gravacao_${safe}_${f.cpf}_${day}.${ext}`);
    } catch (err) {
      console.error("Download face video failed:", err);
      window.open(f.video_url, "_blank", "noopener");
    } finally {
      setDownloadingId(null);
    }
  };

  const downloadFace = async (f: FaceItem) => {
    if (!f.photo_url) return;
    setDownloadingId(f.id);
    try {
      const res = await fetch(f.photo_url);
      if (!res.ok) throw new Error(String(res.status));
      const safe = (f.full_name || "rosto").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 40);
      const day = new Date(f.created_at).toISOString().slice(0, 10);
      downloadBlob(await res.blob(), `rosto_${safe}_${f.cpf}_${day}.jpg`);
    } catch (err) {
      console.error("Download face failed:", err);
      window.open(f.photo_url, "_blank", "noopener");
    } finally {
      setDownloadingId(null);
    }
  };

  const loadCropFor = useCallback(async (name: "default" | "cnh") => {
    let { data } = await supabase.from("crop_settings").select("*").eq("name", name).maybeSingle();
    if (!data) {
      const { data: inserted } = await supabase.from("crop_settings")
        .insert({ name, ...DEFAULT_CROP }).select().single();
      data = inserted;
    }
    return data as unknown as CropSettings | null;
  }, []);

  useEffect(() => {
    const init = async () => {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) { navigate("/admin"); return; }
        setAdminEmail(user.email || "");
        const { data: roles } = await supabase.from("user_roles").select("role").eq("user_id", user.id).eq("role", "admin");
        if (!roles || roles.length === 0) { navigate("/admin"); return; }
        setAuthChecked(true);
      } catch (err) {
        console.error("Auth check failed:", err);
        navigate("/admin");
        return;
      }

      try {
        const [rg, cnh] = await Promise.all([loadCropFor("default"), loadCropFor("cnh")]);
        if (rg) setCropSettingsRg(rg);
        if (cnh) setCropSettingsCnh(cnh);
      } catch (err) {
        console.error("Load crop settings failed:", err);
      }

      await loadDocuments();

      try {
        const { data: keysData } = await supabase.from("api_keys").select("*").order("created_at", { ascending: false });
        if (keysData) setApiKeys(keysData as unknown as ApiKey[]);
      } catch (err) {
        console.error("Load api keys failed:", err);
      }

      setLoading(false);
    };

    init();
  }, [navigate, loadDocuments, loadCropFor]);

  useEffect(() => {
    if (!authChecked || activeSection !== "documents") return;

    void loadDocuments();
    const intervalId = setInterval(() => {
      void loadDocuments();
    }, 5000);

    return () => clearInterval(intervalId);
  }, [authChecked, activeSection, loadDocuments]);

  const regenerateApiKey = async () => {
    if (!apiKeys[0]) return;
    try {
      const newKey = Array.from(crypto.getRandomValues(new Uint8Array(32)))
        .map(b => b.toString(16).padStart(2, '0')).join('');
      await supabase.from("api_keys").update({ api_key: newKey }).eq("id", apiKeys[0].id);
      const { data } = await supabase.from("api_keys").select("*").order("created_at", { ascending: false });
      if (data) setApiKeys(data as unknown as ApiKey[]);
      setMessage("Chave API regenerada com sucesso!");
    } catch (err) {
      console.error("Regenerate key failed:", err);
      setMessage("Erro ao regenerar chave");
    }
    setTimeout(() => setMessage(""), 3000);
  };

  const copyApiKey = () => {
    if (apiKeys[0]) {
      navigator.clipboard.writeText(apiKeys[0].api_key);
      setCopiedKey(true);
      setTimeout(() => setCopiedKey(false), 2000);
    }
  };

  const saveCropSettings = async () => {
    const name = cropTab === "cnh" ? "cnh" : "default";
    const current = cropTab === "cnh" ? cropSettingsCnh : cropSettingsRg;
    if (!current) return;
    setSaving(true);
    try {
      const { front_x, front_y, front_width, front_height, back_x, back_y, back_width, back_height, qr_x, qr_y, qr_width, qr_height, extra_x, extra_y, extra_width, extra_height } = current;
      const payload = { front_x, front_y, front_width, front_height, back_x, back_y, back_width, back_height, qr_x, qr_y, qr_width, qr_height, extra_x, extra_y, extra_width, extra_height };

      const { data, error } = await supabase.from("crop_settings")
        .update(payload).eq("name", name).select();

      if (error) {
        setMessage("Erro ao salvar");
      } else if (!data || data.length === 0) {
        const { data: inserted, error: insertError } = await supabase.from("crop_settings")
          .insert({ name, ...payload }).select().single();
        if (insertError) {
          setMessage("Erro ao salvar");
        } else if (inserted) {
          if (cropTab === "cnh") setCropSettingsCnh(inserted as unknown as CropSettings);
          else setCropSettingsRg(inserted as unknown as CropSettings);
          setMessage("Configurações salvas!");
        }
      } else {
        if (cropTab === "cnh") setCropSettingsCnh(data[0] as unknown as CropSettings);
        else setCropSettingsRg(data[0] as unknown as CropSettings);
        setMessage("Configurações salvas!");
      }
    } catch (err) {
      console.error("Save crop failed:", err);
      setMessage("Erro ao salvar configurações");
    }
    setSaving(false);
    setTimeout(() => setMessage(""), 3000);
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) { setPasswordMessage("As senhas não coincidem"); return; }
    if (newPassword.length < 6) { setPasswordMessage("A senha deve ter pelo menos 6 caracteres"); return; }
    setChangingPassword(true);
    setPasswordMessage("");
    try {
      const { error: signInError } = await supabase.auth.signInWithPassword({ email: adminEmail, password: currentPassword });
      if (signInError) { setPasswordMessage("Senha atual incorreta"); setChangingPassword(false); return; }
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) { setPasswordMessage("Erro ao alterar senha: " + error.message); }
      else { setPasswordMessage("Senha alterada com sucesso!"); setCurrentPassword(""); setNewPassword(""); setConfirmPassword(""); }
    } catch (err) {
      console.error("Password change failed:", err);
      setPasswordMessage("Erro inesperado ao alterar senha");
    }
    setChangingPassword(false);
    setTimeout(() => setPasswordMessage(""), 4000);
  };

  const handleLogout = async () => {
    try { await supabase.auth.signOut(); } catch {}
    navigate("/admin");
  };

  const handleAddDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddMessage("");
    setAddResult(null);
    const cpfClean = addCpf.replace(/\D/g, "");
    if (cpfClean.length !== 11) { setAddMessage("CPF inválido (11 dígitos)"); return; }
    if (!addPdf) { setAddMessage("Selecione um arquivo PDF"); return; }
    if (!apiKeys[0]) { setAddMessage("Chave API não encontrada"); return; }

    setAdding(true);
    try {
      const fd = new FormData();
      fd.append("cpf", cpfClean);
      fd.append("document_type", addType);
      if (addFullName.trim()) fd.append("full_name", addFullName.trim());
      if (addPassword.trim()) fd.append("password", addPassword.trim());
      if (addBirth) fd.append("birth_date", addBirth);
      if (addMother.trim()) fd.append("mother_name", addMother.trim());
      if (addPlace.trim()) fd.append("birthplace", addPlace.trim());
      fd.append("pdf", addPdf);
      if (addPhoto) fd.append("photo", addPhoto);

      const res = await fetch(apiBaseUrl, {
        method: "POST",
        headers: { "x-api-key": apiKeys[0].api_key },
        body: fd,
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setAddMessage(json.message || "Erro ao adicionar documento");
      } else {
        setAddResult({ cpf: cpfClean, password: json.password || json.senha, type: addType });
        setAddMessage("Documento criado com sucesso!");
        setAddCpf(""); setAddFullName(""); setAddPassword(""); setAddBirth(""); setAddMother(""); setAddPlace(""); setAddPdf(null); setAddPhoto(null);
        const fileInput = document.getElementById("admin-add-pdf") as HTMLInputElement | null;
        if (fileInput) fileInput.value = "";
        const photoInput = document.getElementById("admin-add-photo") as HTMLInputElement | null;
        if (photoInput) photoInput.value = "";
        await loadDocuments();
      }
    } catch (err) {
      console.error("Add document failed:", err);
      setAddMessage("Erro inesperado ao adicionar documento");
    }
    setAdding(false);
  };

  const functionsBaseUrl = `${String(import.meta.env.VITE_SUPABASE_URL).replace(/\/$/, "")}/functions/v1`;
  const apiBaseUrl = `${functionsBaseUrl}/receive-rg`;
  const cnhApiUrl = `${apiBaseUrl}/cnh`;
  const loginEndpoint = `${functionsBaseUrl}/rg-login`;
  const publicAppUrl = "https://meudocdigital.com";
  const copyText = (text: string) => navigator.clipboard.writeText(text);

  const filteredDocs = documents.filter((d) => {
    if (docFilter === "all") return true;
    return (d.document_type || "rg") === docFilter;
  });

  const activeCrop = cropTab === "cnh" ? cropSettingsCnh : cropSettingsRg;
  const setActiveCrop = (s: CropSettings) => {
    if (cropTab === "cnh") setCropSettingsCnh(s);
    else setCropSettingsRg(s);
  };

  if (!authChecked) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <div className="govbr-header px-6 py-4 flex items-center justify-between">
        <div className="flex items-baseline gap-1">
          <span className="text-2xl font-extrabold">RG</span>
          <span className="text-2xl font-extrabold text-secondary">Digital</span>
          <span className="text-sm ml-2 opacity-80">Admin</span>
        </div>
        <button onClick={handleLogout} className="flex items-center gap-2 opacity-80 hover:opacity-100">
          <LogOut className="w-5 h-5" /><span className="text-sm">Sair</span>
        </button>
      </div>

      <div className="max-w-6xl mx-auto p-6">
        <div className="flex gap-4 mb-6 border-b border-border overflow-x-auto">
          {([
            { key: "api" as Section, icon: Key, label: "API & Integração" },
            { key: "add" as Section, icon: Plus, label: "Adicionar Documento" },
            { key: "crop" as Section, icon: Settings, label: "Configurar Recortes" },
            { key: "documents" as Section, icon: Users, label: "Documentos" },
            { key: "faces" as Section, icon: ScanFace, label: "Reconhecimento Facial" },
            { key: "profile" as Section, icon: UserCog, label: "Perfil" },
          ]).map(({ key, icon: Icon, label }) => (
            <button key={key} onClick={() => setActiveSection(key)}
              className={`flex items-center gap-2 pb-3 px-2 font-medium transition-colors whitespace-nowrap ${activeSection === key ? "govbr-tab-active" : "govbr-tab-inactive"}`}>
              <Icon className="w-4 h-4" />{label}
            </button>
          ))}
        </div>

        {loading && (
          <div className="flex items-center justify-center py-16">
            <Loader2 className="w-6 h-6 animate-spin text-primary mr-2" />
            <span className="text-muted-foreground">Carregando dados...</span>
          </div>
        )}

        {/* API Section */}
        {!loading && activeSection === "api" && (
          <div className="space-y-6 animate-fade-in">
            <div className="govbr-card">
              <h3 className="text-lg font-bold text-foreground mb-4 flex items-center gap-2">
                <Key className="w-5 h-5 text-primary" /> Chave API do Sistema
              </h3>
              <p className="text-sm text-muted-foreground mb-4">
                Use esta chave para autenticar requisições da sua aplicação externa para este sistema.
              </p>

              {apiKeys[0] ? (
                <div className="space-y-4">
                  <div>
                    <label className="text-sm font-medium text-foreground">API Key</label>
                    <div className="flex items-center gap-2 mt-1">
                      <div className="flex-1 govbr-input py-2.5 font-mono text-sm break-all">
                        {showApiKey ? apiKeys[0].api_key : "••••••••••••••••••••••••••••••••"}
                      </div>
                      <button onClick={() => setShowApiKey(!showApiKey)} className="p-2 rounded-lg hover:bg-muted transition-colors" title={showApiKey ? "Ocultar" : "Mostrar"}>
                        {showApiKey ? <EyeOff className="w-5 h-5 text-muted-foreground" /> : <Eye className="w-5 h-5 text-muted-foreground" />}
                      </button>
                      <button onClick={copyApiKey} className="p-2 rounded-lg hover:bg-muted transition-colors" title="Copiar">
                        <Copy className="w-5 h-5 text-muted-foreground" />
                      </button>
                    </div>
                    {copiedKey && <p className="text-xs text-accent mt-1">Copiado!</p>}
                  </div>
                  <button onClick={regenerateApiKey} className="flex items-center gap-2 text-sm text-destructive hover:underline">
                    <RefreshCw className="w-4 h-4" /> Regenerar chave (invalida a anterior)
                  </button>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">Nenhuma chave API encontrada.</p>
              )}

              {message && <p className="text-sm text-accent mt-2">{message}</p>}
            </div>

            <div className="govbr-card">
              <h3 className="text-lg font-bold text-foreground mb-4 flex items-center gap-2">
                <Settings className="w-5 h-5 text-primary" /> Endpoints & URLs do Sistema
              </h3>
              <p className="text-sm text-muted-foreground mb-4">
                Use estas URLs no seu sistema externo. O endpoint principal é o <strong>receive-rg</strong> — todos os documentos (RG e CNH Náutica) são enviados para ele.
              </p>

              <div className="space-y-3 text-sm">
                {[
                  { label: "📥 Receber RG Digital", value: apiBaseUrl, method: "POST", note: "Envie CPF + PDF. Senha gerada automaticamente." },
                  { label: "⚓ Receber CNH Náutica", value: cnhApiUrl, method: "POST", note: "Endpoint próprio para CNH: envie CPF + PDF, sem document_type." },
                  { label: "🔐 Login do app (uso interno)", value: loginEndpoint, method: "POST", note: "Chamado automaticamente pelo app" },
                  { label: "🌐 URL pública do app (domínio)", value: publicAppUrl, method: "GET", note: "Link que abre o app no navegador / dentro do APK" },
                ].map((ep) => (
                  <div key={ep.value} className="border border-border rounded-lg p-3 bg-muted/30">
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="font-semibold text-foreground text-sm">{ep.label}</span>
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-primary/10 text-primary">{ep.method}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <code className="flex-1 block bg-card border border-border rounded p-2 text-xs font-mono break-all">
                        {ep.value}
                      </code>
                      <button onClick={() => copyText(ep.value)} className="p-2 rounded-lg hover:bg-muted transition-colors shrink-0" title="Copiar">
                        <Copy className="w-4 h-4 text-muted-foreground" />
                      </button>
                    </div>
                    <p className="text-xs text-muted-foreground mt-1">{ep.note}</p>
                  </div>
                ))}

                <div className="border border-border rounded-lg p-3 bg-muted/30">
                  <span className="font-semibold text-foreground text-sm">🔑 Header de autenticação (obrigatório no receive-rg)</span>
                  <div className="flex items-center gap-2 mt-1">
                    <code className="flex-1 block bg-card border border-border rounded p-2 text-xs font-mono break-all">
                      x-api-key: {apiKeys[0]?.api_key || "—"}
                    </code>
                    {apiKeys[0] && (
                      <button onClick={() => copyText(`x-api-key: ${apiKeys[0].api_key}`)} className="p-2 rounded-lg hover:bg-muted transition-colors shrink-0" title="Copiar">
                        <Copy className="w-4 h-4 text-muted-foreground" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="bg-accent/10 border border-accent/30 rounded-lg p-3">
                  <p className="text-xs text-foreground">
                    <strong>📤 Resposta do receive-rg:</strong> retorna <code className="font-mono">cpf</code>, <code className="font-mono">password</code>, <code className="font-mono">login</code>, <code className="font-mono">senha</code> e <code className="font-mono">document_type</code> — use esses valores como credenciais do usuário no seu outro sistema.
                  </p>
                </div>
              </div>
            </div>

            <div className="govbr-card">
              <h3 className="text-lg font-bold text-foreground mb-4 flex items-center gap-2">
                <FileText className="w-5 h-5 text-primary" /> Documentação da API
              </h3>

              <div className="space-y-4 text-sm">
                <div>
                  <h4 className="font-semibold text-foreground mb-1">Endpoint</h4>
                  <div className="flex items-center gap-2">
                    <code className="flex-1 block bg-muted rounded-lg p-3 text-xs font-mono break-all">
                      POST {apiBaseUrl}
                    </code>
                    <button onClick={() => { navigator.clipboard.writeText(apiBaseUrl); }} className="p-2 rounded-lg hover:bg-muted transition-colors shrink-0" title="Copiar URL">
                      <Copy className="w-4 h-4 text-muted-foreground" />
                    </button>
                  </div>
                </div>

                <div className="bg-secondary/10 border border-secondary/30 rounded-lg p-3">
                  <h4 className="font-semibold text-foreground mb-1">⚓ CNH Náutica sem document_type</h4>
                  <p className="text-xs text-foreground mb-2">
                    Se o seu outro sistema só envia CPF + PDF, use o endpoint próprio da CNH Náutica:
                  </p>
                  <div className="flex items-center gap-2">
                    <code className="flex-1 block bg-card border border-border rounded p-2 text-xs font-mono break-all">
                      POST {cnhApiUrl}
                    </code>
                    <button onClick={() => copyText(cnhApiUrl)} className="p-2 rounded-lg hover:bg-muted transition-colors shrink-0" title="Copiar URL CNH">
                      <Copy className="w-4 h-4 text-muted-foreground" />
                    </button>
                  </div>
                  <p className="text-xs text-muted-foreground mt-2">
                    Também continua aceitando <strong>document_type=cnh</strong> no endpoint principal. O mesmo CPF pode ter RG e CHA Náutica: a senha é uma só por CPF, e a do documento criado por último vale para os dois. O login abre o documento mais recente e a Carteira de documentos mostra os dois.
                  </p>
                </div>

                <div>
                  <h4 className="font-semibold text-foreground mb-1">Headers obrigatórios</h4>
                  <div className="bg-muted rounded-lg p-3 text-xs font-mono space-y-1">
                    <p><strong>x-api-key:</strong> SUA_CHAVE_API</p>
                    <p><strong>Content-Type:</strong> multipart/form-data <span className="text-muted-foreground">(ou application/json)</span></p>
                    <p className="font-sans">Com FormData ou cURL -F, deixe o cliente definir Content-Type e boundary automaticamente. Com JSON, envie Content-Type: application/json.</p>
                    <p className="font-sans">A chave do painel é privada: use somente no servidor do seu outro sistema, nunca no navegador dos usuários.</p>
                  </div>
                </div>

                <div>
                  <h4 className="font-semibold text-foreground mb-1">Opção 1: FormData (recomendado)</h4>
                  <div className="bg-muted rounded-lg p-3 text-xs font-mono space-y-1">
                    <p><strong>cpf</strong> (obrigatório) — CPF do usuário (apenas números)</p>
                    <p><strong>document_type</strong> (opcional) — "rg" ou "cnh"; no endpoint /cnh não precisa enviar</p>
                    <p><strong>full_name</strong> (opcional) — Nome completo</p>
                    <p><strong>birth_date</strong> (opcional) — Data de nascimento, AAAA-MM-DD ou DD/MM/AAAA (também aceita data_nascimento)</p>
                    <p><strong>mother_name</strong> (opcional) — Nome da mãe (também aceita nome_mae)</p>
                    <p><strong>birthplace</strong> (opcional) — Naturalidade, ex.: SAO JOSE DO RIO PRETO/SP (também aceita naturalidade)</p>
                    <p><strong>password</strong> (opcional) — Senha do login: qualquer texto de 1 a 64 caracteres, sem regra de força (também aceita senha). Sem ela, o sistema gera 6 dígitos aleatórios</p>
                    <p><strong>pdf</strong> — Arquivo PDF; obrigatório apenas se nenhuma imagem do documento for enviada</p>
                    <p><strong>front_image / back_image / qr_image</strong> — Imagens da frente, verso e QR Code; alternativa ao PDF. Envie pelo menos um arquivo do documento</p>
                    <p><strong>photo</strong> (opcional) — Foto do titular, separada do documento (também aceita foto ou photo_image)</p>
                    <p><strong>expires_at</strong> (opcional) — Data de expiração (ISO 8601, padrão: 60 dias)</p>
                  </div>
                </div>

                <div>
                  <h4 className="font-semibold text-foreground mb-1">Opção 2: JSON com Base64</h4>
                  <div className="bg-muted rounded-lg p-3 text-xs font-mono space-y-1">
                    <p><strong>cpf</strong> (obrigatório) — CPF do usuário</p>
                    <p><strong>document_type</strong> (opcional) — "rg" ou "cnh"; no endpoint /cnh não precisa enviar</p>
                    <p><strong>full_name</strong> (opcional) — Nome completo</p>
                    <p><strong>birth_date</strong> (opcional) — Data de nascimento, AAAA-MM-DD ou DD/MM/AAAA (também aceita data_nascimento)</p>
                    <p><strong>mother_name</strong> (opcional) — Nome da mãe (também aceita nome_mae)</p>
                    <p><strong>birthplace</strong> (opcional) — Naturalidade, ex.: SAO JOSE DO RIO PRETO/SP (também aceita naturalidade)</p>
                    <p><strong>password</strong> (opcional) — Senha do login: qualquer texto de 1 a 64 caracteres, sem regra de força (também aceita senha). Sem ela, o sistema gera 6 dígitos aleatórios</p>
                    <p><strong>pdf_base64</strong> — PDF em Base64; obrigatório apenas se nenhuma imagem do documento for enviada</p>
                    <p><strong>front_image_base64 / back_image_base64 / qr_image_base64</strong> — Imagens do documento em Base64, como alternativa ao PDF</p>
                    <p><strong>photo_base64</strong> (opcional) — Foto do titular em Base64 (também aceita foto_base64)</p>
                    <p>Base64 pode ser puro ou conter o prefixo data:...;base64,. Não envie uma URL no lugar do arquivo ou do Base64.</p>
                    <p><strong>expires_at</strong> (opcional) — Data de expiração (ISO 8601)</p>
                    <p className="text-muted-foreground">Na VPS não há leitura por IA: nome, nascimento, nome da mãe e naturalidade que não forem enviados ficam em branco.</p>
                  </div>
                </div>

                <div>
                  <h4 className="font-semibold text-foreground mb-1">Resposta de Sucesso (200)</h4>
                  <pre className="bg-muted rounded-lg p-3 text-xs font-mono overflow-x-auto">{`{
  "success": true,
  "ok": true,
  "status": "success",
  "message": "Documento criado/atualizado com sucesso",
  "cpf": "12345678901",
  "login": "12345678901",
  "password": "482916",
  "senha": "482916",
  "document_type": "rg",
  "expires_at": "2027-02-24T14:46:00.000Z",
  "credentials": {
    "cpf": "12345678901",
    "password": "482916",
    "document_type": "rg",
    "expires_at": "2027-02-24T14:46:00.000Z"
  }
}`}</pre>
                </div>

                <div className="bg-muted rounded-lg p-3 space-y-2 text-xs">
                  <h4 className="font-semibold text-foreground text-sm">Compatibilidade de campos e resposta</h4>
                  <p>cpf também aceita login ou username; full_name aceita fullName ou nome; birth_date aceita birthDate, data_nascimento, dataNascimento ou nascimento; mother_name aceita motherName, nome_mae, nomeMae, mae ou mãe; birthplace aceita naturalidade, birth_place ou birthPlace; expires_at aceita expiresAt.</p>
                  <p>document_type aceita documentType, tipo ou type. Use rg ou cnh. Também é possível indicar o tipo pelo header x-document-type ou x-doc-type, ou pela URL. Um tipo válido no corpo tem prioridade; sem tipo reconhecido, o endpoint principal usa rg.</p>
                  <p>Na resposta, username é igual a cpf; pass é igual a password; documentType e tipo são iguais a document_type. Os objetos credentials, data e result repetem as mesmas credenciais. O exemplo acima é resumido e usa dados fictícios.</p>
                </div>

                <div className="bg-muted rounded-lg p-3 space-y-2 text-xs">
                  <h4 className="font-semibold text-foreground text-sm">Velocidade, processamento e solicitações simultâneas</h4>
                  <p>A chave e a criação/atualização do login são verificadas em uma única operação. Os arquivos são salvos em paralelo depois da resposta. O HTTP 200 confirma as credenciais, não a conclusão do envio dos arquivos.</p>
                  <p>Envie full_name, birth_date, mother_name e birthplace. Na VPS não há leitura automática por IA: os dados pessoais devem ser enviados pelo seu sistema ou preenchidos no painel. Nome é salvo junto com o login; os demais dados são salvos em segundo plano com os arquivos e podem aparecer somente no próximo acesso.</p>
                  <p>Pedidos de CPFs diferentes podem ser enviados em paralelo. Para o mesmo CPF e tipo, o registro é atualizado, não duplicado; pedidos próximos preservam a senha pela janela de 5 segundos baseada na última atualização. Isso não garante a ordem dos arquivos de pedidos concorrentes: evite enviar versões diferentes do mesmo documento ao mesmo tempo.</p>
                  <p>A resposta sempre traz a senha que vale para o login. Se você enviar password (ou senha), ela é usada exatamente como veio (espaços nas pontas são removidos), mesmo que o CPF já exista; se não enviar, é gerada uma senha aleatória de seis dígitos. Senhas com mais de 64 caracteres ou com quebra de linha são recusadas com 400. A senha vale por CPF: se o CPF já tiver o outro tipo de documento (por exemplo, um RG criado antes da CHA Náutica), a senha do documento criado por último passa a valer para os dois, e o login abre o mais recente, enquanto a Carteira mostra os dois. expires_at usa 60 dias quando omitido.</p>
                </div>

                <div className="bg-muted rounded-lg p-3 space-y-2 text-xs">
                  <h4 className="font-semibold text-foreground text-sm">Erros do receive-rg</h4>
                  <p>400: CPF ausente ou sem 11 dígitos, documento ausente, senha inválida (mais de 64 caracteres), nascimento ou validade inválidos. 401: chave ausente, inválida ou inativa. 405: método diferente de POST. 500: falha ao salvar ou erro interno.</p>
                  <pre className="font-mono whitespace-pre-wrap">{JSON.stringify({ success: false, message: "CPF inválido: informe os 11 dígitos" }, null, 2)}</pre>
                  <p>Confira o status HTTP e success antes de usar as credenciais. Falhas posteriores de upload ou IA não alteram o HTTP 200 já recebido. Não repita automaticamente erros 400/401; corrija os campos ou a chave.</p>
                </div>

                <div className="bg-muted rounded-lg p-3 space-y-2 text-xs">
                  <h4 className="font-semibold text-foreground text-sm">Login e reconhecimento facial (uso interno do app)</h4>
                  <p>rg-login recebe JSON com cpf e password. RG e CNH Náutica seguem o mesmo fluxo. No primeiro acesso de cada geração, face_required=true e face_token acompanham apenas os dados básicos; o documento completo é liberado após o registro da foto por face-verify.</p>
                  <p>Quando o reconhecimento já está aprovado, face_required=false e face_token=null. Uma nova geração de login pede reconhecimento novamente. A rejeição no painel bloqueia o próximo login, mas não encerra uma sessão que já está aberta.</p>
                  <p>Essas etapas são executadas pelo app; seu outro sistema continua enviando os documentos para receive-rg. O domínio público do app é meudocdigital.com. Na VPS, a API fica em https://api.meudocdigital.com/functions/v1; use a chave criada no painel da VPS, não uma chave da versão anterior.</p>
                </div>

                <div>
                  <h4 className="font-semibold text-foreground mb-1">Exemplo cURL — RG</h4>
                  <pre className="bg-muted rounded-lg p-3 text-xs font-mono overflow-x-auto whitespace-pre-wrap">{`# password é opcional: sem ele o sistema gera 6 dígitos aleatórios
curl -X POST "${apiBaseUrl}" \\
  -H "x-api-key: SUA_CHAVE_API" \\
  -F "cpf=12345678901" \\
  -F "document_type=rg" \\
  -F "full_name=João Silva" \\
  -F "birth_date=1990-05-17" \\
  -F "mother_name=Maria Silva" \\
  -F "birthplace=SAO JOSE DO RIO PRETO/SP" \\
  -F "password=minhasenha" \\
  -F "pdf=@rg.pdf" \\
  -F "photo=@foto.jpg"   # opcional: foto do titular`}</pre>
                </div>

                <div>
                  <h4 className="font-semibold text-foreground mb-1">Exemplo cURL — CNH Náutica (só CPF + PDF)</h4>
                  <pre className="bg-muted rounded-lg p-3 text-xs font-mono overflow-x-auto whitespace-pre-wrap">{`curl -X POST "${cnhApiUrl}" \\
  -H "x-api-key: SUA_CHAVE_API" \\
  -F "cpf=12345678901" \\
  -F "pdf=@cnh_nautica.pdf"

# Alternativa no endpoint principal:
curl -X POST "${apiBaseUrl}" \\
  -H "x-api-key: SUA_CHAVE_API" \\
  -F "cpf=12345678901" \\
  -F "document_type=cnh" \\
  -F "pdf=@cnh_nautica.pdf"`}</pre>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Add Document Section */}
        {!loading && activeSection === "add" && (
          <div className="govbr-card animate-fade-in max-w-2xl">
            <h3 className="text-lg font-bold text-foreground mb-2 flex items-center gap-2">
              <Plus className="w-5 h-5 text-primary" /> Adicionar Documento Manualmente
            </h3>
            <p className="text-sm text-muted-foreground mb-4">
              Envie um RG Digital ou CNH Náutica informando CPF + PDF. A senha pode ser escolhida por você (qualquer texto) ou gerada automaticamente com 6 dígitos, e os recortes seguem a configuração salva para o tipo escolhido.
            </p>

            <form onSubmit={handleAddDocument} className="space-y-4">
              <div>
                <label className="text-sm font-medium text-foreground">Tipo de documento</label>
                <div className="flex gap-2 mt-1">
                  {([
                    { key: "rg" as const, label: "RG Digital" },
                    { key: "cnh" as const, label: "CNH Náutica" },
                  ]).map(({ key, label }) => (
                    <button type="button" key={key} onClick={() => setAddType(key)}
                      className={`flex-1 py-2 px-3 rounded-lg border text-sm font-medium transition-colors ${addType === key ? "bg-primary text-primary-foreground border-primary" : "bg-background border-border text-foreground hover:bg-muted"}`}>
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-sm font-medium text-foreground">CPF (apenas números)</label>
                <input type="text" inputMode="numeric" maxLength={11} className="govbr-input mt-1"
                  value={addCpf} onChange={(e) => setAddCpf(e.target.value.replace(/\D/g, ""))}
                  placeholder="00000000000" required />
              </div>

              <div>
                <label className="text-sm font-medium text-foreground">Nome completo (opcional)</label>
                <input type="text" className="govbr-input mt-1"
                  value={addFullName} onChange={(e) => setAddFullName(e.target.value)}
                  placeholder="Nome do titular" />
              </div>

              <div>
                <label htmlFor="admin-add-password" className="text-sm font-medium text-foreground">Senha do login (opcional)</label>
                <input id="admin-add-password" type="text" autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false}
                  maxLength={64} className="govbr-input mt-1 font-mono"
                  value={addPassword} onChange={(e) => setAddPassword(e.target.value)}
                  placeholder="Deixe em branco para gerar 6 dígitos aleatórios" />
                <p className="text-xs text-muted-foreground mt-1">Pode ser qualquer senha, de 1 a 64 caracteres, sem regra de força.</p>
              </div>

              <p className="text-xs text-muted-foreground">
                Os campos abaixo são opcionais: o que ficar em branco continua sem preenchimento.
              </p>
              <div>
                <label className="text-sm font-medium text-foreground">Data de nascimento</label>
                <input type="date" className="govbr-input mt-1" max={new Date().toISOString().slice(0, 10)}
                  value={addBirth} onChange={(e) => setAddBirth(e.target.value)} />
              </div>
              <div>
                <label className="text-sm font-medium text-foreground">Nome da mãe</label>
                <input type="text" className="govbr-input mt-1" maxLength={200}
                  value={addMother} onChange={(e) => setAddMother(e.target.value)} placeholder="Nome da mãe" />
              </div>
              <div>
                <label className="text-sm font-medium text-foreground">Naturalidade</label>
                <input type="text" className="govbr-input mt-1" maxLength={200}
                  value={addPlace} onChange={(e) => setAddPlace(e.target.value)} placeholder="CIDADE/UF" />
              </div>

              <div>
                <label className="text-sm font-medium text-foreground">Arquivo PDF</label>
                <input id="admin-add-pdf" type="file" accept="application/pdf"
                  className="govbr-input mt-1 file:mr-3 file:py-1 file:px-3 file:rounded file:border-0 file:bg-primary file:text-primary-foreground"
                  onChange={(e) => setAddPdf(e.target.files?.[0] || null)} required />
                {addPdf && <p className="text-xs text-muted-foreground mt-1">Selecionado: {addPdf.name}</p>}
              </div>

              <div>
                <label className="text-sm font-medium text-foreground">Foto do titular (opcional)</label>
                <input id="admin-add-photo" type="file" accept="image/*"
                  className="govbr-input mt-1 file:mr-3 file:py-1 file:px-3 file:rounded file:border-0 file:bg-primary file:text-primary-foreground"
                  onChange={(e) => setAddPhoto(e.target.files?.[0] || null)} />
                <p className="text-xs text-muted-foreground mt-1">Aparece no canto superior direito do app do usuário. Ele também pode trocar a foto.</p>
              </div>

              <button type="submit" className="govbr-btn w-full flex items-center justify-center gap-2" disabled={adding}>
                {adding ? <><Loader2 className="w-4 h-4 animate-spin" /> Enviando...</> : <><Upload className="w-4 h-4" /> Criar documento</>}
              </button>

              {addMessage && (
                <p className={`text-sm ${addMessage.includes("sucesso") ? "text-accent" : "text-destructive"}`}>{addMessage}</p>
              )}

              {addResult && (
                <div className="border border-accent/30 bg-accent/10 rounded-lg p-3 text-sm space-y-1">
                  <p className="font-semibold text-foreground">Credenciais do login ({addResult.type === "cnh" ? "CNH Náutica" : "RG Digital"}):</p>
                  <p><strong>CPF:</strong> <code className="font-mono">{addResult.cpf}</code></p>
                  <p><strong>Senha:</strong> <code className="font-mono font-bold">{addResult.password}</code></p>
                  <button type="button" onClick={() => copyText(`CPF: ${addResult.cpf}\nSenha: ${addResult.password}`)}
                    className="text-xs text-primary hover:underline mt-1 flex items-center gap-1">
                    <Copy className="w-3 h-3" /> Copiar credenciais
                  </button>
                </div>
              )}
            </form>
          </div>
        )}

        {/* Crop Section */}
        {!loading && activeSection === "crop" && (
          <div className="govbr-card animate-fade-in">
            <h3 className="text-lg font-bold text-foreground mb-2 flex items-center gap-2">
              <Settings className="w-5 h-5 text-primary" /> Configurar Regiões de Recorte
            </h3>
            <p className="text-sm text-muted-foreground mb-4">
              Cada tipo de documento tem sua própria matriz: frente, meio, verso e QR Code, na ordem em que aparecem no documento. Deixe a largura de “Verso” em 0 quando a folha tiver só dois blocos.
            </p>

            <div className="flex gap-2 mb-4 border-b border-border">
              {([
                { key: "rg" as CropTab, label: "RG Digital" },
                { key: "cnh" as CropTab, label: "CNH Náutica" },
              ]).map(({ key, label }) => (
                <button key={key} onClick={() => setCropTab(key)}
                  className={`px-4 pb-2 font-medium text-sm transition-colors ${cropTab === key ? "govbr-tab-active" : "govbr-tab-inactive"}`}>
                  {label}
                </button>
              ))}
            </div>

            {activeCrop ? (
              <>
                <CropOverlayEditor cropSettings={activeCrop} onCropChange={setActiveCrop} />
                <div className="flex gap-2 mt-6">
                  <button onClick={saveCropSettings} className="govbr-btn flex-1" disabled={saving}>
                    {saving ? "Salvando..." : `Salvar Configurações (${cropTab === "cnh" ? "CNH Náutica" : "RG Digital"})`}
                  </button>
                </div>
                {message && <p className={`text-sm mt-2 ${message.includes("Erro") ? "text-destructive" : "text-accent"}`}>{message}</p>}
              </>
            ) : (
              <p className="text-muted-foreground text-center py-8">Configurações de recorte não encontradas.</p>
            )}
          </div>
        )}

        {/* Documents Section */}
        {!loading && activeSection === "documents" && (
          <div className="govbr-card animate-fade-in">
            <div className="flex items-center justify-between gap-3 mb-4 flex-wrap">
              <h3 className="text-lg font-bold text-foreground flex items-center gap-2">
                <Users className="w-5 h-5 text-primary" /> Documentos Gerados ({filteredDocs.length})
              </h3>
              <button
                onClick={loadDocuments}
                disabled={loadingDocuments}
                className="govbr-btn px-3 py-2 text-sm flex items-center gap-2 disabled:opacity-60"
              >
                <RefreshCw className={`w-4 h-4 ${loadingDocuments ? "animate-spin" : ""}`} />
                Atualizar
              </button>
            </div>

            <div className="flex gap-2 mb-4 border-b border-border">
              {([
                { key: "all" as DocFilter, label: `Todos (${documents.length})` },
                { key: "rg" as DocFilter, label: `RG (${documents.filter(d => (d.document_type || "rg") === "rg").length})` },
                { key: "cnh" as DocFilter, label: `CNH Náutica (${documents.filter(d => d.document_type === "cnh").length})` },
              ]).map(({ key, label }) => (
                <button key={key} onClick={() => setDocFilter(key)}
                  className={`px-4 pb-2 font-medium text-sm transition-colors ${docFilter === key ? "govbr-tab-active" : "govbr-tab-inactive"}`}>
                  {label}
                </button>
              ))}
            </div>

            {documentsError && (
              <p className="text-sm text-destructive mb-3">{documentsError}</p>
            )}

            {filteredDocs.length === 0 ? (
              <p className="text-muted-foreground text-center py-8">Nenhum documento gerado ainda.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border">
                      <th className="text-left py-3 px-2 font-semibold text-foreground">Tipo</th>
                      <th className="text-left py-3 px-2 font-semibold text-foreground">CPF</th>
                      <th className="text-left py-3 px-2 font-semibold text-foreground">Nome</th>
                      <th className="text-left py-3 px-2 font-semibold text-foreground">Senha</th>
                      <th className="text-left py-3 px-2 font-semibold text-foreground">Criado em</th>
                      <th className="text-left py-3 px-2 font-semibold text-foreground">Expira em</th>
                      <th className="text-left py-3 px-2 font-semibold text-foreground">PDF</th>
                      <th className="text-left py-3 px-2 font-semibold text-foreground">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredDocs.map((doc) => {
                      const expired = new Date(doc.expires_at) <= new Date();
                      const type = doc.document_type || "rg";
                      const isCnh = type === "cnh";
                      return (
                        <tr key={`${type}-${doc.id}`} className="border-b border-border hover:bg-muted/50">
                          <td className="py-3 px-2">
                            <span className={`px-2 py-1 rounded-full text-xs font-medium ${isCnh ? "bg-secondary/20 text-secondary" : "bg-primary/10 text-primary"}`}>
                              {isCnh ? "CNH Náutica" : "RG"}
                            </span>
                          </td>
                          <td className="py-3 px-2 font-mono">{doc.cpf}</td>
                          <td className="py-3 px-2">{doc.full_name || "—"}</td>
                          <td className="py-3 px-2 font-mono font-bold">{doc.password || "—"}</td>
                          <td className="py-3 px-2">{new Date(doc.created_at).toLocaleDateString("pt-BR")}</td>
                          <td className="py-3 px-2">{new Date(doc.expires_at).toLocaleDateString("pt-BR")}</td>
                          <td className="py-3 px-2">
                            {doc.original_pdf_url ? (
                              <a href={doc.original_pdf_url} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline flex items-center gap-1">
                                <FileText className="w-4 h-4" /> Baixar
                              </a>
                            ) : "—"}
                          </td>
                          <td className="py-3 px-2">
                            <span className={`px-2 py-1 rounded-full text-xs font-medium ${expired ? "bg-destructive/10 text-destructive" : "bg-accent/10 text-accent"}`}>
                              {expired ? "Expirado" : "Ativo"}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Face recognition Section */}
        {!loading && activeSection === "faces" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div>
                <h2 className="text-xl font-bold">Reconhecimento facial</h2>
                <p className="text-sm text-muted-foreground">
                  Quem confirmou o rosto no primeiro acesso ({facesTotal}), com a foto e a gravação da câmera. Todos entram aprovados; rejeitar bloqueia o login.
                </p>
              </div>
              <button onClick={() => void loadFaces(0)} disabled={loadingFaces}
                className="flex items-center gap-2 text-sm text-primary font-medium">
                <RefreshCw className={`w-4 h-4 ${loadingFaces ? "animate-spin" : ""}`} /> Atualizar
              </button>
            </div>
            {facesError && <p role="alert" className="text-sm text-destructive">{facesError}</p>}
            {!loadingFaces && !facesError && faces.length === 0 && (
              <p className="text-sm text-muted-foreground py-8 text-center">Nenhum reconhecimento facial feito ainda.</p>
            )}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {faces.map((f, i) => (
                <div key={f.id} className="bg-card border border-border rounded-lg overflow-hidden animate-fade-in">
                  {f.photo_url
                    ? (
                      <button type="button" onClick={() => setViewFace(f)} aria-label={`Ampliar rosto de ${f.full_name ?? f.cpf}`} className="block w-full bg-muted animate-pulse [&:has(img[data-ready])]:animate-none">
                        <img src={f.photo_url} alt={`Rosto de ${f.full_name ?? f.cpf}`} loading={i < 12 ? "eager" : "lazy"} decoding="async"
                          onLoad={(e) => e.currentTarget.setAttribute("data-ready", "")}
                          className="w-full aspect-[4/3] object-cover" />
                      </button>
                    )
                    : <div className="w-full aspect-[4/3] bg-muted flex items-center justify-center text-sm text-muted-foreground">Foto indisponível</div>}
                  {f.video_url && (
                    <button type="button" onClick={() => setViewFace(f)} aria-label={`Ver gravação de ${f.full_name ?? f.cpf}`}
                      className="w-full flex items-center justify-center gap-2 bg-primary/10 text-primary text-xs font-semibold py-2">
                      <Video className="w-3.5 h-3.5" /> Ver gravação da câmera
                    </button>
                  )}
                  <div className="p-3 space-y-2">
                    <div>
                      <p className="font-semibold text-sm truncate">{f.full_name || "Sem nome"}</p>
                      <p className="text-xs text-muted-foreground">
                        CPF {f.cpf.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4")} · {f.document_type === "cnh" ? "CHA Náutica" : "RG"}
                      </p>
                      <p className="text-xs text-muted-foreground">{new Date(f.created_at).toLocaleString("pt-BR")}</p>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className={`inline-flex items-center gap-1 text-xs font-semibold rounded-full px-2.5 py-1 ${
                        f.status === "approved" ? "bg-accent/15 text-accent" : "bg-destructive/15 text-destructive"}`}>
                        {f.status === "approved" ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Ban className="w-3.5 h-3.5" />}
                        {f.status === "approved" ? "Aprovado" : "Rejeitado"}
                      </span>
                      <div className="flex items-center gap-2">
                      {f.photo_url && (
                        <button onClick={() => void downloadFace(f)} disabled={downloadingId === f.id} aria-label="Baixar foto"
                          className="text-xs font-semibold text-primary border border-primary/40 rounded-full px-2.5 py-1.5 disabled:opacity-60 flex items-center gap-1">
                          {downloadingId === f.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />} Baixar
                        </button>
                      )}
                      {f.status === "approved" ? (
                        <button onClick={() => void reviewFace(f.id, "rejected")} disabled={reviewingId === f.id}
                          className="text-xs font-semibold text-destructive border border-destructive/40 rounded-full px-3 py-1.5 disabled:opacity-60">
                          {reviewingId === f.id ? "Aguarde..." : "Rejeitar"}
                        </button>
                      ) : (
                        <button onClick={() => void reviewFace(f.id, "approved")} disabled={reviewingId === f.id}
                          className="text-xs font-semibold text-primary border border-primary/40 rounded-full px-3 py-1.5 disabled:opacity-60">
                          {reviewingId === f.id ? "Aguarde..." : "Aprovar"}
                        </button>
                      )}
                      </div>
                    </div>
                    <button onClick={() => setFaceToDelete(f)} disabled={deletingFaceId === f.id}
                      className="w-full flex items-center justify-center gap-1.5 text-xs font-semibold text-destructive border border-destructive/40 rounded-full px-3 py-1.5 disabled:opacity-60">
                      {deletingFaceId === f.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                      {deletingFaceId === f.id ? "Excluindo..." : "Excluir facial"}
                    </button>
                  </div>
                </div>
              ))}
            </div>
            {loadingFaces && <p className="text-center text-sm text-muted-foreground flex items-center justify-center gap-2"><Loader2 className="w-4 h-4 animate-spin" /> Carregando fotos...</p>}
            {facesError && faces.length > 0 && faces.length < facesTotal && (
              <button onClick={() => void loadFaces(faces.length)} disabled={loadingFaces}
                className="block mx-auto text-sm font-medium text-primary border border-primary/40 rounded-full px-5 py-2">
                Tentar carregar o restante
              </button>
            )}
            <AlertDialog open={!!faceToDelete} onOpenChange={(o) => { if (!o && !deletingFaceId) setFaceToDelete(null); }}>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Excluir esta facial?</AlertDialogTitle>
                  <AlertDialogDescription>
                    A foto e a gravação de {faceToDelete?.full_name || "Sem nome"} serão apagadas e não poderão ser recuperadas.
                    O reconhecimento facial será pedido de novo na próxima vez que essa pessoa entrar.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel disabled={!!deletingFaceId}>Cancelar</AlertDialogCancel>
                  <AlertDialogAction disabled={!!deletingFaceId}
                    className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                    onClick={(e) => { e.preventDefault(); if (faceToDelete) void deleteFace(faceToDelete); }}>
                    {deletingFaceId ? "Excluindo..." : "Excluir"}
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
            <Dialog open={!!viewFace} onOpenChange={(o) => { if (!o) setViewFace(null); }}>
              <DialogContent className="max-w-2xl p-3 max-h-[95vh] overflow-y-auto">
                <DialogTitle className="pr-6 text-base">{viewFace?.full_name || "Sem nome"}</DialogTitle>
                <DialogDescription className="text-xs">
                  {viewFace ? `${new Date(viewFace.created_at).toLocaleString("pt-BR")} · ${viewFace.document_type === "cnh" ? "CHA Náutica" : "RG"}` : ""}
                </DialogDescription>
                {viewFace?.photo_url && <img src={viewFace.photo_url} alt={`Rosto de ${viewFace.full_name ?? viewFace.cpf}`} className="w-full max-h-[70vh] object-contain rounded bg-muted" />}
                {viewFace?.video_url && (
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-muted-foreground">Gravação da câmera, da abertura até a foto</p>
                    <video key={viewFace.id} src={viewFace.video_url} controls playsInline preload="metadata"
                      className="w-full max-h-[50vh] rounded bg-black" />
                    <button onClick={() => void downloadFaceVideo(viewFace)} disabled={downloadingId === `v-${viewFace.id}`}
                      className="mx-auto flex items-center gap-2 text-sm font-semibold text-primary border border-primary/40 rounded-full px-5 py-2 disabled:opacity-60">
                      {downloadingId === `v-${viewFace.id}` ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />} Baixar gravação
                    </button>
                  </div>
                )}
                {viewFace && (
                  <button onClick={() => void downloadFace(viewFace)} disabled={downloadingId === viewFace.id}
                    className="mx-auto flex items-center gap-2 text-sm font-semibold text-primary border border-primary/40 rounded-full px-5 py-2 disabled:opacity-60">
                    <Download className="w-4 h-4" /> Baixar foto
                  </button>
                )}
              </DialogContent>
            </Dialog>
          </div>
        )}

        {/* Profile Section */}
        {!loading && activeSection === "profile" && (
          <div className="govbr-card animate-fade-in max-w-lg">
            <h3 className="text-lg font-bold text-foreground mb-4 flex items-center gap-2">
              <UserCog className="w-5 h-5 text-primary" /> Alterar Senha
            </h3>
            <p className="text-sm text-muted-foreground mb-4">Email: {adminEmail}</p>
            <form onSubmit={handlePasswordChange} className="space-y-4">
              <div>
                <label className="text-sm font-medium text-foreground">Senha atual</label>
                <input type="password" className="govbr-input mt-1" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} required />
              </div>
              <div>
                <label className="text-sm font-medium text-foreground">Nova senha</label>
                <input type="password" className="govbr-input mt-1" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required minLength={6} />
              </div>
              <div>
                <label className="text-sm font-medium text-foreground">Confirmar nova senha</label>
                <input type="password" className="govbr-input mt-1" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} required minLength={6} />
              </div>
              {passwordMessage && <p className={`text-sm ${passwordMessage.includes("sucesso") ? "text-accent" : "text-destructive"}`}>{passwordMessage}</p>}
              <button type="submit" className="govbr-btn w-full" disabled={changingPassword}>
                {changingPassword ? "Alterando..." : "Alterar Senha"}
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
};

export default AdminDashboard;
