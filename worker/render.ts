import path from "node:path";
import { bundle } from "@remotion/bundler";
import { renderMedia, selectComposition } from "@remotion/renderer";
import type { RenderPlan } from "../shared/plan";

let serveUrl: Promise<string> | null = null;

function getBundle() {
  serveUrl ??= bundle({
    entryPoint: path.resolve("remotion/index.ts"),
    publicDir: path.resolve("public"),
  }).catch((err) => {
    serveUrl = null;
    throw err;
  });
  return serveUrl;
}

export async function renderPlan(opts: { composition: string; plan: RenderPlan; output: string; onProgress: (p: number) => void }) {
  const url = await getBundle();
  const inputProps = { plan: opts.plan };
  const composition = await selectComposition({ serveUrl: url, id: opts.composition, inputProps, chromiumOptions: { gl: "angle" } });
  await renderMedia({
    composition,
    serveUrl: url,
    codec: "h264",
    crf: 20,
    audioBitrate: "192k",
    outputLocation: opts.output,
    inputProps,
    timeoutInMilliseconds: 120_000,
    // three.js animation skills need WebGL in headless Chrome.
    chromiumOptions: { gl: "angle" },
    onProgress: ({ progress }) => opts.onProgress(progress),
  });
}
