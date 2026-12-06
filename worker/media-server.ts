// Remotion fetches media over HTTP. This loopback server exposes storage/ to
// the renderer only (bound to 127.0.0.1).
import { createReadStream, statSync } from "node:fs";
import http from "node:http";
import path from "node:path";
import { STORAGE_ROOT } from "./paths";

const TYPES: Record<string, string> = {
  ".mp4": "video/mp4",
  ".mov": "video/quicktime",
  ".webm": "video/webm",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
};

export const mediaPort = Number(process.env.WORKER_MEDIA_PORT || 3123);

export function mediaUrl(relPath: string) {
  return `http://127.0.0.1:${mediaPort}/${relPath.split(path.sep).join("/")}`;
}

export function startMediaServer() {
  const server = http.createServer((req, res) => {
    const rel = decodeURIComponent((req.url ?? "/").split("?")[0]).replace(/^\/+/, "");
    const file = path.resolve(STORAGE_ROOT, rel);
    if (!file.startsWith(STORAGE_ROOT + path.sep)) return void res.writeHead(403).end();
    let size: number;
    try {
      size = statSync(file).size;
    } catch {
      return void res.writeHead(404).end();
    }
    const type = TYPES[path.extname(file).toLowerCase()] ?? "application/octet-stream";
    const range = req.headers.range?.match(/bytes=(\d*)-(\d*)/);
    if (range) {
      const start = range[1] ? Number(range[1]) : 0;
      const end = range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
      res.writeHead(206, {
        "Content-Type": type,
        "Content-Range": `bytes ${start}-${end}/${size}`,
        "Content-Length": end - start + 1,
        "Accept-Ranges": "bytes",
        "Access-Control-Allow-Origin": "*",
      });
      createReadStream(file, { start, end }).pipe(res);
      return;
    }
    res.writeHead(200, { "Content-Type": type, "Content-Length": size, "Accept-Ranges": "bytes", "Access-Control-Allow-Origin": "*" });
    createReadStream(file).pipe(res);
  });
  server.listen(mediaPort, "127.0.0.1");
  return server;
}
