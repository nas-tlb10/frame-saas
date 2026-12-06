import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import path from "node:path";

function run(bin: string, args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(bin, args, { windowsHide: true });
    let out = "";
    let err = "";
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (err += d));
    child.on("error", reject);
    child.on("close", (code) => (code === 0 ? resolve(out) : reject(new Error(`${bin} a échoué (${code}): ${err.slice(-800)}`))));
  });
}

const ensureDir = (file: string) => mkdirSync(path.dirname(file), { recursive: true });

export type Probe = { duration: number; width: number; height: number; fps: number; hasAudio: boolean };

export async function probe(file: string): Promise<Probe> {
  const json = JSON.parse(await run("ffprobe", ["-v", "error", "-print_format", "json", "-show_streams", "-show_format", file]));
  const video = json.streams.find((s: { codec_type: string }) => s.codec_type === "video");
  const audio = json.streams.find((s: { codec_type: string }) => s.codec_type === "audio");
  const [num, den] = String(video?.avg_frame_rate ?? "30/1").split("/").map(Number);
  // Phone footage stores rotation as side data; swap dims for portrait.
  const rotation = Math.abs(Number(video?.side_data_list?.find((d: { rotation?: number }) => d.rotation !== undefined)?.rotation ?? video?.tags?.rotate ?? 0));
  const swap = rotation === 90 || rotation === 270;
  return {
    duration: Number(json.format?.duration ?? video?.duration ?? 0),
    width: Number(swap ? video?.height : video?.width) || 0,
    height: Number(swap ? video?.width : video?.height) || 0,
    fps: den ? num / den : 30,
    hasAudio: !!audio,
  };
}

/** Constant 30 fps H.264, short side 1080 px: reliable for Remotion and in sync. */
export async function normalize(input: string, output: string) {
  ensureDir(output);
  await run("ffmpeg", [
    "-y", "-i", input,
    "-vf", "scale='if(gt(iw,ih),-2,1080)':'if(gt(iw,ih),1080,-2)',fps=30,format=yuv420p",
    "-c:v", "libx264", "-preset", "veryfast", "-crf", "18",
    "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2",
    "-movflags", "+faststart",
    output,
  ]);
}

/** Small proxy the director model watches. */
export async function proxy(input: string, output: string) {
  ensureDir(output);
  await run("ffmpeg", [
    "-y", "-i", input,
    "-vf", "scale='if(gt(iw,ih),-2,360)':'if(gt(iw,ih),360,-2)',fps=10",
    "-c:v", "libx264", "-preset", "veryfast", "-crf", "32",
    "-c:a", "aac", "-b:a", "48k", "-ac", "1",
    output,
  ]);
}

export async function extractWav(input: string, output: string) {
  ensureDir(output);
  await run("ffmpeg", ["-y", "-i", input, "-vn", "-ar", "16000", "-ac", "1", "-c:a", "pcm_s16le", output]);
}

export async function frameAt(input: string, seconds: number, output: string, width = 360) {
  ensureDir(output);
  await run("ffmpeg", ["-y", "-ss", seconds.toFixed(2), "-i", input, "-frames:v", "1", "-vf", `scale=${width}:-2`, "-q:v", "4", output]);
}

/** Silent clip of the given length, used when a clip has no audio track. */
export async function silentWav(seconds: number, output: string) {
  ensureDir(output);
  await run("ffmpeg", ["-y", "-f", "lavfi", "-i", "anullsrc=r=16000:cl=mono", "-t", seconds.toFixed(2), "-c:a", "pcm_s16le", output]);
}
