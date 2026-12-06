"use server";

import bcrypt from "bcryptjs";
import { redirect } from "next/navigation";
import { createSession, destroySession } from "@/lib/auth";
import { grantCredits } from "@/lib/credits";
import { db } from "@/lib/db";

export type AuthState = { error?: string } | undefined;

export async function login(_: AuthState, form: FormData): Promise<AuthState> {
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const password = String(form.get("password") ?? "");
  const user = await db.user.findUnique({ where: { email } });
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) return { error: "E-mail ou mot de passe incorrect." };
  await createSession(user.id);
  redirect("/app");
}

export async function signup(_: AuthState, form: FormData): Promise<AuthState> {
  const name = String(form.get("name") ?? "").trim();
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const password = String(form.get("password") ?? "");
  if (!name || !/^\S+@\S+\.\S+$/.test(email)) return { error: "Nom et e-mail valides requis." };
  if (password.length < 8) return { error: "Le mot de passe doit contenir au moins 8 caractères." };
  if (await db.user.findUnique({ where: { email } })) return { error: "Un compte existe déjà avec cet e-mail." };

  const user = await db.user.create({ data: { name, email, passwordHash: await bcrypt.hash(password, 10) } });
  const free = Number(process.env.SIGNUP_FREE_CREDITS ?? 0);
  if (free > 0) await grantCredits(user.id, free, "signup", "Crédits de bienvenue", `signup:${user.id}`);
  await createSession(user.id);
  redirect("/app");
}

export async function logout() {
  await destroySession();
  redirect("/login");
}
