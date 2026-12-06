import "server-only";
import { spawn } from "node:child_process";
import { NextResponse } from "next/server";
import { getUser } from "./auth";
import { db } from "./db";

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export async function apiUser() {
  const user = await getUser();
  if (!user) throw new HttpError(401, "Non connecté");
  return user;
}

export async function ownedProject(projectId: string, userId: string) {
  const project = await db.project.findFirst({ where: { id: projectId, userId }, include: { style: true } });
  if (!project) throw new HttpError(404, "Projet introuvable");
  return project;
}

/** Wraps a route handler: HttpError -> JSON error response. */
export function handle<A extends unknown[]>(fn: (...args: A) => Promise<Response>) {
  return async (...args: A) => {
    try {
      return await fn(...args);
    } catch (err) {
      if (err instanceof HttpError) return NextResponse.json({ error: err.message }, { status: err.status });
      if (err instanceof Error && err.name === "InsufficientCredits") return NextResponse.json({ error: err.message, code: "credits" }, { status: 402 });
      console.error(err);
      return NextResponse.json({ error: "Erreur serveur" }, { status: 500 });
    }
  };
}

export function probeDuration(file: string): Promise<{ duration: number; width: number; height: number }> {
  return new Promise((resolve) => {
    const child = spawn("ffprobe", ["-v", "error", "-print_format", "json", "-show_format", "-show_streams", "-select_streams", "v:0", file], { windowsHide: true });
    let out = "";
    child.stdout.on("data", (d) => (out += d));
    child.on("error", () => resolve({ duration: 0, width: 0, height: 0 }));
    child.on("close", () => {
      try {
        const j = JSON.parse(out);
        const v = j.streams?.[0] ?? {};
        resolve({ duration: Number(j.format?.duration ?? 0), width: Number(v.width ?? 0), height: Number(v.height ?? 0) });
      } catch {
        resolve({ duration: 0, width: 0, height: 0 });
      }
    });
  });
}
