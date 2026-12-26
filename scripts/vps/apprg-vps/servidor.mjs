// Servidor de produção do site do APPRG: entrega o build estático (dist) com cache longo nos arquivos com hash
// e cai no index.html nas rotas do app. A compressão é feita pelo Caddy na frente.
import { createServer } from "node:http";
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { extname, join, normalize } from "node:path";

const RAIZ = join(process.cwd(), "dist");
const PORTA = Number(process.env.PORT || 3000);
const TIPOS = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8", ".svg": "image/svg+xml",
  ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".gif": "image/gif",
  ".ico": "image/x-icon", ".woff": "font/woff", ".woff2": "font/woff2", ".ttf": "font/ttf", ".txt": "text/plain; charset=utf-8",
  ".wasm": "application/wasm", ".task": "application/octet-stream", ".pdf": "application/pdf", ".mp4": "video/mp4",
  ".webmanifest": "application/manifest+json", ".xml": "application/xml",
};

async function arquivo(caminho) {
  try { const s = await stat(caminho); return s.isFile() ? s : null; } catch { return null; }
}

function enviar(req, res, caminho, s, cache) {
  const etag = `W/"${s.size.toString(16)}-${s.mtimeMs.toString(16)}"`;
  res.setHeader("Content-Type", TIPOS[extname(caminho).toLowerCase()] || "application/octet-stream");
  res.setHeader("Cache-Control", cache);
  res.setHeader("ETag", etag);
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (req.headers["if-none-match"] === etag) { res.statusCode = 304; return res.end(); }
  res.setHeader("Content-Length", s.size);
  if (req.method === "HEAD") return res.end();
  createReadStream(caminho).on("error", () => res.destroy()).pipe(res);
}

const servidor = createServer(async (req, res) => {
  try {
    if (req.method !== "GET" && req.method !== "HEAD") { res.statusCode = 405; return res.end(); }
    const url = new URL(req.url || "/", "http://local");
    if (url.pathname === "/saude") { res.setHeader("Cache-Control", "no-store"); return res.end("ok"); }
    let rel;
    try { rel = normalize(decodeURIComponent(url.pathname)).replace(/^([/\\])+/, ""); } catch { res.statusCode = 400; return res.end(); }
    if (rel.startsWith("..")) { res.statusCode = 400; return res.end(); }
    const caminho = join(RAIZ, rel);
    const s = rel ? await arquivo(caminho) : null;
    if (s) {
      const imutavel = rel.startsWith("assets/");
      return enviar(req, res, caminho, s, imutavel ? "public, max-age=31536000, immutable" : "public, max-age=3600");
    }
    // arquivo com extensão que não existe: 404 de verdade; rotas do app: index.html
    if (extname(rel) && !rel.endsWith(".html")) { res.statusCode = 404; return res.end("não encontrado"); }
    const index = join(RAIZ, "index.html");
    return enviar(req, res, index, await stat(index), "no-cache");
  } catch {
    res.statusCode = 500; res.end();
  }
});
// O Caddy reaproveita conexões por 2 s; aqui elas duram mais, para o Caddy fechar primeiro e nunca pegar conexão morta (502).
servidor.keepAliveTimeout = 15000;
servidor.headersTimeout = 20000;
servidor.listen(PORTA, "0.0.0.0", () => console.log(`APPRG no ar na porta ${PORTA}`));
for (const sinal of ["SIGTERM", "SIGINT"]) process.on(sinal, () => servidor.close(() => process.exit(0)));
