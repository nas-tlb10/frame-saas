// Background worker: picks queued jobs one at a time.
// Run alongside the web app (`npm run dev` starts both).
import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { startMediaServer, mediaPort } from "./media-server";
import { failJob, processJob } from "./pipeline";
import { ensureWhisper } from "./whisper";

const db = new PrismaClient();

async function main() {
  startMediaServer();
  console.log(`worker prêt — serveur média sur 127.0.0.1:${mediaPort}`);
  if (process.env.DIRECTOR_MOCK === "1") console.warn("⚠ DIRECTOR_MOCK=1 : directeur simulé, Gemini n'est pas appelé.");
  else if (process.env.DIRECTOR_PROVIDER === "openrouter") console.log(`directeur : OpenRouter (${process.env.OPENROUTER_MODEL})`);
  else if (!process.env.GEMINI_API_KEY) console.warn("⚠ GEMINI_API_KEY absente : les rendus échoueront à l'étape directeur.");
  ensureWhisper().catch((err) => console.warn("whisper indisponible :", err.message));

  // Jobs interrupted by a restart go back to the queue.
  await db.job.updateMany({ where: { status: "running" }, data: { status: "queued" } });

  for (;;) {
    const job = await db.job.findFirst({ where: { status: "queued" }, orderBy: { createdAt: "asc" } });
    if (!job) {
      await new Promise((r) => setTimeout(r, 1500));
      continue;
    }
    // Claim it (guards against a second worker).
    const claimed = await db.job.updateMany({ where: { id: job.id, status: "queued" }, data: { status: "running", startedAt: new Date() } });
    if (claimed.count === 0) continue;
    try {
      await processJob(db, job);
    } catch (err) {
      await failJob(db, job, err).catch((e) => console.error(e));
    }
  }
}

main();
