import { NextResponse } from "next/server";
import { apiUser, handle } from "@/lib/api";
import { db } from "@/lib/db";

export const POST = handle(async (req: Request) => {
  const user = await apiUser();
  const body = await req.json().catch(() => ({}));
  const style = await db.style.findFirst({ where: { active: true }, orderBy: { sortOrder: "asc" } });
  const project = await db.project.create({
    data: {
      userId: user.id,
      title: String(body.title || "Nouveau film").slice(0, 120),
      styleId: style?.id,
      aspect: style?.aspects.split(",")[0] ?? "9:16",
    },
  });
  return NextResponse.json({ id: project.id });
});
