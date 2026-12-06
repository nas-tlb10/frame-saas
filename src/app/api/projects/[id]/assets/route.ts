// Images the customer attaches to a change request (logo, picture).
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { apiUser, handle, HttpError, ownedProject } from "@/lib/api";
import { db } from "@/lib/db";
import { safeName, storagePath } from "@/lib/storage";

type Ctx = { params: Promise<{ id: string }> };

const TYPES: Record<string, string> = { "image/png": ".png", "image/jpeg": ".jpg", "image/webp": ".webp", "image/svg+xml": ".svg" };

export const POST = handle(async (req: Request, { params }: Ctx) => {
  const user = await apiUser();
  const project = await ownedProject((await params).id, user.id);
  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) throw new HttpError(400, "Fichier manquant");
  const ext = TYPES[file.type];
  if (!ext) throw new HttpError(400, "Image PNG, JPG, WebP ou SVG uniquement");
  if (file.size > 15 * 1024 ** 2) throw new HttpError(413, "Image trop lourde (15 Mo max)");

  const asset = await db.asset.create({ data: { projectId: project.id, filename: safeName(file.name), path: "", mime: file.type } });
  const rel = path.join("projects", project.id, "assets", `${asset.id}${ext}`);
  await mkdir(path.dirname(storagePath(rel)), { recursive: true });
  await writeFile(storagePath(rel), Buffer.from(await file.arrayBuffer()));
  await db.asset.update({ where: { id: asset.id }, data: { path: rel } });
  return NextResponse.json({ id: asset.id, filename: asset.filename });
});
