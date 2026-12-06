import "server-only";
import path from "node:path";

export const STORAGE_ROOT = path.resolve(process.cwd(), "storage");

export function storagePath(rel: string) {
  const abs = path.resolve(STORAGE_ROOT, rel);
  if (!abs.startsWith(STORAGE_ROOT + path.sep)) throw new Error("Chemin invalide");
  return abs;
}

/** URL the browser uses for a stored file (auth-checked route). */
export function mediaHref(rel: string | null | undefined) {
  return rel ? `/api/media/${rel.split(path.sep).join("/")}` : null;
}

export function safeName(name: string) {
  return name.replace(/[^\w.\- ]+/g, "_").slice(0, 120);
}
