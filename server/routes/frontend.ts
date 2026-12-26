// Statikus frontend kiszolgálás: a React/Vite build a dist/ alá kerül
// (dist/index.html + dist/assets/*), a backend tsc kimenete dist/server/* —
// ezért SOHA nem szolgáljuk ki a teljes dist/-et (szerverkód szivárogna),
// csak az index.html-t, az assets/-t és a public/ mappát.
// Ha nincs frontend build, a 0.9.4 legacy oldal a fallback (őszintén).
import fs from "node:fs";
import path from "node:path";
import express, { type Express, type Request, type Response } from "express";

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

/** Beállítja a GET / + statikus asset kiszolgálást. */
export function mountFrontend(app: Express, root: string, fallbackHtml: () => string): void {
  const d = frontendDirs(root);
  if (fs.existsSync(d.distAssets)) app.use("/assets", express.static(d.distAssets));
  if (fs.existsSync(d.publicDir)) app.use(express.static(d.publicDir));
  app.get("/", (_req: Request, res: Response) => {
    const index = frontendIndexFile(root);
    if (index) return res.sendFile(index);
    return res.type("html").send(fallbackHtml());
  });
}
