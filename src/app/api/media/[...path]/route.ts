// Serves stored files to their owner, with Range support for the video player.
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { apiUser, handle, HttpError, ownedProject } from "@/lib/api";
import { storagePath } from "@/lib/storage";

type Ctx = { params: Promise<{ path: string[] }> };

const TYPES: Record<string, string> = {
  ".mp4": "video/mp4",
  ".jpg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
};

export const GET = handle(async (req: Request, { params }: Ctx) => {
  const parts = (await params).path;
  if (parts[0] !== "projects" || !parts[1]) throw new HttpError(404, "Introuvable");
  const user = await apiUser();
  const project = await ownedProject(parts[1], user.id);
  const rel = parts.join("/");
  const abs = storagePath(rel);
  const info = await stat(abs).catch(() => null);
  if (!info?.isFile()) throw new HttpError(404, "Introuvable");

  const type = TYPES[path.extname(abs).toLowerCase()] ?? "application/octet-stream";
  const headers: Record<string, string> = { "Content-Type": type, "Accept-Ranges": "bytes", "Cache-Control": "private, max-age=3600" };
  const url = new URL(req.url);
  if (url.searchParams.get("download")) {
    const name = `${project.title.replace(/[^\w\- ]+/g, "").trim() || "film"}${url.searchParams.get("v") ? ` - V${url.searchParams.get("v")}` : ""}${path.extname(abs)}`;
    headers["Content-Disposition"] = `attachment; filename="${encodeURIComponent(name)}"; filename*=UTF-8''${encodeURIComponent(name)}`;
  }

  const range = req.headers.get("range")?.match(/bytes=(\d*)-(\d*)/);
  if (range) {
    const start = range[1] ? Number(range[1]) : 0;
    const end = range[2] ? Math.min(Number(range[2]), info.size - 1) : info.size - 1;
    const stream = Readable.toWeb(createReadStream(abs, { start, end })) as ReadableStream;
    return new Response(stream, {
      status: 206,
      headers: { ...headers, "Content-Range": `bytes ${start}-${end}/${info.size}`, "Content-Length": String(end - start + 1) },
    });
  }
  const stream = Readable.toWeb(createReadStream(abs)) as ReadableStream;
  return new Response(stream, { headers: { ...headers, "Content-Length": String(info.size) } });
});
