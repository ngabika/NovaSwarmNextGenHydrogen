// Statikus frontend kiszolgálás: a React/Vite build a dist/ alá kerül
// (dist/index.html + dist/assets/*), a backend tsc kimenete dist/server/* —
// ezért SOHA nem szolgáljuk ki a teljes dist/-et (szerverkód szivárogna),
// csak az index.html-t, az assets/-t és a public/ mappát.
// Ha nincs frontend build, a 0.9.4 legacy oldal a fallback (őszintén).
// 0.9.7: gzip tömörítés (saját, node:zlib, új függőség nélkül) +
// hash-elt assetek immutable cache, index.html no-cache.
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import type { Express, Request, Response } from "express";

export interface FrontendDirs {
  distIndex: string;
  distAssets: string;
  publicDir: string;
  publicIndex: string;
}

export function frontendDirs(root: string): FrontendDirs {
  const override = process.env.NOVASWARM_FRONTEND_DIR;
  const dist = override ? path.resolve(override) : path.join(root, "dist");
  return {
    distIndex: path.join(dist, "index.html"),
    distAssets: path.join(dist, "assets"),
    publicDir: path.join(root, "public"),
    publicIndex: path.join(root, "public", "index.html"),
  };
}

export function frontendIndexFile(root: string): string | null {
  const d = frontendDirs(root);
  if (fs.existsSync(d.distIndex)) return d.distIndex;
  if (fs.existsSync(d.publicIndex)) return d.publicIndex;
  return null;
}

const CONTENT_TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
  ".map": "application/json; charset=utf-8",
};
const COMPRESSIBLE = new Set([".html", ".js", ".mjs", ".css", ".json", ".svg", ".txt", ".map"]);
export const IMMUTABLE_CACHE = "public, max-age=31536000, immutable";
export const INDEX_CACHE = "no-cache";

// Gzip eredmény cache: ETag (méret+mtime) kulccsal, így újrabuild
// után nem szolgálunk elavult tömörített tartalmat.
const gzipCache = new Map<string, Buffer>();
export const gzipCacheSize = () => gzipCache.size;

const acceptsGzip = (req: Request): boolean =>
  /\bgzip\b/.test(String(req.headers["accept-encoding"] || ""));

function sendBuffer(
  req: Request,
  res: Response,
  body: Buffer,
  contentType: string,
  cacheControl: string,
  etag: string,
  ext: string,
): void {
  res.setHeader("Content-Type", contentType);
  res.setHeader("Cache-Control", cacheControl);
  res.setHeader("ETag", etag);
  res.setHeader("Vary", "Accept-Encoding");
  if (req.headers["if-none-match"] === etag) {
    res.status(304).end();
    return;
  }
  if (COMPRESSIBLE.has(ext) && body.length > 512 && acceptsGzip(req)) {
    const key = etag + ":" + body.length;
    let gz = gzipCache.get(key);
    if (!gz) {
      gz = zlib.gzipSync(body, { level: 6 });
      if (gzipCache.size > 64) gzipCache.clear();
      gzipCache.set(key, gz);
    }
    res.setHeader("Content-Encoding", "gzip");
    res.setHeader("Content-Length", gz.length);
    res.status(200).end(req.method === "HEAD" ? undefined : gz);
    return;
  }
  res.setHeader("Content-Length", body.length);
  res.status(200).end(req.method === "HEAD" ? undefined : body);
}

function serveFile(req: Request, res: Response, file: string, cacheControl: string): boolean {
  let stat: fs.Stats;
  try {
    stat = fs.statSync(file);
  } catch {
    return false;
  }
  if (!stat.isFile()) return false;
  const ext = path.extname(file).toLowerCase();
  const etag = `"${stat.size.toString(16)}-` + `${Math.floor(stat.mtimeMs).toString(16)}"`;
  sendBuffer(
    req,
    res,
    fs.readFileSync(file),
    CONTENT_TYPES[ext] ?? "application/octet-stream",
    cacheControl,
    etag,
    ext,
  );
  return true;
}

/** Beállítja a GET / + statikus asset kiszolgálást. */
export function mountFrontend(app: Express, root: string, fallbackHtml: () => string): void {
  const d = frontendDirs(root);
  // Hash-elt Vite assetek: tartalom-hash a fájlnévben, immutable cache.
  app.get("/assets/*", (req: Request, res: Response) => {
    const rel = decodeURIComponent(req.path.slice("/assets/".length));
    const file = path.resolve(d.distAssets, rel);
    if (
      !file.startsWith(path.resolve(d.distAssets) + path.sep) ||
      !serveFile(req, res, file, IMMUTABLE_CACHE)
    )
      res.status(404).type("text").send("not found");
  });
  // public/ fájlok: rövid cache, index.html kivételével (az no-cache).
  app.get("*", (req: Request, res: Response, next) => {
    if (req.path === "/" || req.path.startsWith("/api/") || req.path === "/healthz") return next();
    const rel = decodeURIComponent(req.path.slice(1));
    const file = path.resolve(d.publicDir, rel);
    if (!file.startsWith(path.resolve(d.publicDir) + path.sep)) return next();
    const cache = path.basename(file) === "index.html" ? INDEX_CACHE : "public, max-age=3600";
    if (!serveFile(req, res, file, cache)) return next();
  });
  app.get("/", (req: Request, res: Response) => {
    const index = frontendIndexFile(root);
    if (index && serveFile(req, res, index, INDEX_CACHE)) return;
    const body = Buffer.from(fallbackHtml(), "utf8");
    sendBuffer(
      req,
      res,
      body,
      "text/html; charset=utf-8",
      INDEX_CACHE,
      `"legacy-${body.length.toString(16)}"`,
      ".html",
    );
  });
}
