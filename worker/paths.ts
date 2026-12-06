import path from "node:path";

export const STORAGE_ROOT = path.resolve(process.cwd(), "storage");

export function storagePath(...parts: string[]) {
  return path.join(STORAGE_ROOT, ...parts);
}
