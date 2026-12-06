// Upserts every folder in styles/ into the Style table.
// A style folder holds style.json (metadata + pricing), SKILL.md (director rulebook)
// and optional references/*.md appended to the director context.
import "dotenv/config";
import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import { PrismaClient } from "@prisma/client";
import { syncAnimations } from "./sync-animations";

const prisma = new PrismaClient();
const stylesDir = path.resolve("styles");

async function readReferences(dir: string) {
  const refDir = path.join(dir, "references");
  try {
    const files = (await readdir(refDir)).filter((f) => f.endsWith(".md")).sort();
    const parts = await Promise.all(
      files.map(async (f) => `<!-- reference: ${f} -->\n${await readFile(path.join(refDir, f), "utf8")}`),
    );
    return parts.join("\n\n");
  } catch {
    return "";
  }
}

async function main() {
  const entries = await readdir(stylesDir);
  for (const entry of entries) {
    const dir = path.join(stylesDir, entry);
    if (!(await stat(dir)).isDirectory()) continue;
    const meta = JSON.parse(await readFile(path.join(dir, "style.json"), "utf8"));
    const skillMarkdown = await readFile(path.join(dir, "SKILL.md"), "utf8");
    const references = await readReferences(dir);
    const data = {
      name: meta.name,
      tagline: meta.tagline ?? "",
      description: meta.description ?? "",
      costCredits: meta.costCredits,
      revisionCost: meta.revisionCost ?? Math.ceil(meta.costCredits / 3),
      aspects: meta.aspects ?? "9:16",
      renderer: meta.renderer ?? meta.slug,
      theme: meta.theme ?? "premium",
      swatch: meta.swatch ?? "",
      sortOrder: meta.sortOrder ?? 0,
      active: meta.active ?? true,
      skillMarkdown,
      references,
    };
    await prisma.style.upsert({ where: { slug: meta.slug }, create: { slug: meta.slug, ...data }, update: data });
    console.log(`✓ style "${meta.slug}" — ${data.costCredits} cr (révision ${data.revisionCost} cr)`);
  }
}

main()
  .then(syncAnimations)
  .finally(() => prisma.$disconnect());
