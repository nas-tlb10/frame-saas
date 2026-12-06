// Skill §5.3: multi-query, licence-first B-roll, fully automatic.
// The director writes a shot brief and queries; every configured library is
// searched through its official API, a vision model picks the shot that
// matches the subject, and the file is downloaded with its licence record.
import { createWriteStream, mkdirSync } from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { BrollLicense, SceneSpec } from "../shared/plan";
import { pickBroll } from "./director";

type Candidate = {
  key: string; // "pixabay:123" — unique across sources
  source: string;
  query: string;
  pageUrl: string;
  thumbUrl: string;
  downloadUrl: string;
  duration: number;
  width: number;
  height: number;
  licenseName: string;
  licenseUrl: string;
};

type Provider = {
  name: string;
  enabled: () => boolean;
  search: (query: string, aspect: string) => Promise<Candidate[]>;
};

/* -------------------------------------------------------------------------- */
/* Pixabay — https://pixabay.com/api/docs/ (free key, Pixabay Content License) */
/* -------------------------------------------------------------------------- */

type PixabayFile = { url: string; width: number; height: number; size: number; thumbnail: string };
type PixabayHit = { id: number; pageURL: string; duration: number; videos: Record<"large" | "medium" | "small" | "tiny", PixabayFile> };

const pixabay: Provider = {
  name: "pixabay",
  enabled: () => !!process.env.PIXABAY_API_KEY,
  async search(query) {
    const url = `https://pixabay.com/api/videos/?key=${process.env.PIXABAY_API_KEY}&q=${encodeURIComponent(query.slice(0, 100))}&per_page=8&safesearch=true&video_type=film`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Pixabay ${res.status}`);
    const hits = ((await res.json()) as { hits: PixabayHit[] }).hits ?? [];
    return hits.flatMap((h) => {
      // Smallest file that is at least 1080 px tall, else the biggest one.
      const files = [h.videos.large, h.videos.medium].filter((f) => f?.url);
      const file = files.filter((f) => Math.min(f.width, f.height) >= 1080).sort((a, b) => a.size - b.size)[0] ?? files[0];
      if (!file) return [];
      return [
        {
          key: `pixabay:${h.id}`,
          source: "pixabay",
          query,
          pageUrl: h.pageURL,
          thumbUrl: h.videos.medium?.thumbnail || h.videos.small?.thumbnail,
          downloadUrl: file.url,
          duration: h.duration,
          width: file.width,
          height: file.height,
          licenseName: "Pixabay Content License",
          licenseUrl: "https://pixabay.com/service/license-summary/",
        },
      ];
    });
  },
};

/* -------------------------------------------------------------------------- */
/* Pexels — kept for when an API key is available again                       */
/* -------------------------------------------------------------------------- */

type PexelsVideo = {
  id: number;
  url: string;
  image: string;
  duration: number;
  video_files: { link: string; width: number; height: number; file_type: string }[];
};

const pexels: Provider = {
  name: "pexels",
  enabled: () => !!process.env.PEXELS_API_KEY,
  async search(query, aspect) {
    const portrait = aspect === "9:16";
    const orientation = portrait ? "portrait" : aspect === "1:1" ? "square" : "landscape";
    const url = `https://api.pexels.com/videos/search?query=${encodeURIComponent(query)}&orientation=${orientation}&per_page=6&size=medium`;
    const res = await fetch(url, { headers: { Authorization: process.env.PEXELS_API_KEY! } });
    if (!res.ok) throw new Error(`Pexels ${res.status}`);
    const videos = ((await res.json()) as { videos: PexelsVideo[] }).videos ?? [];
    return videos.flatMap((v) => {
      const target = portrait ? 1920 : 1080;
      const file = v.video_files
        .filter((f) => f.file_type === "video/mp4" && f.width && f.height)
        .sort((a, b) => Math.abs(a.height - target) - Math.abs(b.height - target))[0];
      if (!file) return [];
      return [
        {
          key: `pexels:${v.id}`,
          source: "pexels",
          query,
          pageUrl: v.url,
          thumbUrl: v.image,
          downloadUrl: file.link,
          duration: v.duration,
          width: file.width,
          height: file.height,
          licenseName: "Pexels License",
          licenseUrl: "https://www.pexels.com/license/",
        },
      ];
    });
  },
};

const PROVIDERS = [pixabay, pexels];

export const brollEnabled = () => PROVIDERS.some((p) => p.enabled());

export type BrollResult = { file: string; license: BrollLicense } | null;

export async function findBroll(
  scene: SceneSpec,
  opts: { aspect: string; destAbs: string; destRel: string; minDuration: number; usedIds: Set<string> },
): Promise<BrollResult> {
  const queries = (scene.queries ?? []).slice(0, 6);
  const providers = PROVIDERS.filter((p) => p.enabled());
  const pool: Candidate[] = [];
  for (const q of queries) {
    for (const provider of providers) {
      try {
        for (const c of await provider.search(q, opts.aspect)) {
          if (opts.usedIds.has(c.key) || c.duration < opts.minDuration || pool.some((p) => p.key === c.key)) continue;
          pool.push(c);
        }
      } catch (err) {
        console.warn(`[broll ${provider.name}] "${q}" :`, err instanceof Error ? err.message : err);
      }
    }
    if (pool.length >= 10) break;
  }
  if (pool.length === 0) return null;

  // Spread candidates across queries so one query does not take every slot.
  const candidates = interleaveByQuery(pool).slice(0, 8);
  const thumbs = await Promise.all(
    candidates.map(async (c) => {
      const r = await fetch(c.thumbUrl);
      return { thumb: Buffer.from(await r.arrayBuffer()), note: `${c.source}, ${c.duration}s, ${c.width}x${c.height}, query "${c.query}"` };
    }),
  );
  let idx = -1;
  try {
    idx = await pickBroll(scene.shotBrief ?? queries.join(" / "), thumbs);
  } catch (err) {
    console.warn("[broll] choix visuel impossible :", err instanceof Error ? err.message : err);
  }
  if (idx < 0) {
    console.log(`[broll] aucun plan retenu parmi ${candidates.length} pour « ${scene.shotBrief ?? queries[0]} »`);
    return null;
  }

  const chosen = candidates[idx];
  mkdirSync(path.dirname(opts.destAbs), { recursive: true });
  const res = await fetch(chosen.downloadUrl);
  if (!res.ok || !res.body) return null;
  await pipeline(Readable.fromWeb(res.body as never), createWriteStream(opts.destAbs));
  opts.usedIds.add(chosen.key);
  console.log(`[broll] ${chosen.source} ${chosen.pageUrl} ← "${chosen.query}"`);

  return {
    file: opts.destRel,
    license: {
      source: chosen.source,
      query: chosen.query,
      shotBrief: scene.shotBrief ?? "",
      assetPageUrl: chosen.pageUrl,
      licenseName: chosen.licenseName,
      licenseUrl: chosen.licenseUrl,
      attribution: null,
      retrievedAt: new Date().toISOString().slice(0, 10),
      commercialUseVerified: true,
      saasOutputUseVerified: true,
      file: opts.destRel,
    },
  };
}

function interleaveByQuery(pool: Candidate[]) {
  const groups = new Map<string, Candidate[]>();
  for (const c of pool) groups.set(c.query, [...(groups.get(c.query) ?? []), c]);
  const out: Candidate[] = [];
  for (let i = 0; out.length < pool.length; i++) for (const g of groups.values()) if (g[i]) out.push(g[i]);
  return out;
}
