import "server-only";
import { db } from "./db";

export class InsufficientCredits extends Error {
  name = "InsufficientCredits";
  constructor(public needed: number, public balance: number) {
    super(`Crédits insuffisants : ${needed} nécessaires, ${balance} disponibles.`);
  }
}

/** Packs sold. Prices in euro cents. */
export const PACKS = [
  { id: "pack-60", credits: 60, price: 1299, label: "Découverte", note: "2 films Premium" },
  { id: "pack-150", credits: 150, price: 2999, label: "Créateur", note: "5 films Premium" },
  { id: "pack-400", credits: 400, price: 6999, label: "Studio", note: "13 films Premium" },
] as const;

export function findPack(id: string) {
  return PACKS.find((p) => p.id === id);
}

export async function grantCredits(userId: string, amount: number, kind: string, label: string, reference?: string) {
  await db.$transaction([
    db.creditTransaction.create({ data: { userId, amount, kind, label, reference } }),
    db.user.update({ where: { id: userId }, data: { credits: { increment: amount } } }),
  ]);
}

/** Atomic debit: fails if the balance would go negative. */
export async function debitCredits(userId: string, amount: number, kind: string, label: string, reference?: string) {
  await db.$transaction(async (tx) => {
    const updated = await tx.user.updateMany({ where: { id: userId, credits: { gte: amount } }, data: { credits: { decrement: amount } } });
    if (updated.count === 0) {
      const user = await tx.user.findUniqueOrThrow({ where: { id: userId } });
      throw new InsufficientCredits(amount, user.credits);
    }
    await tx.creditTransaction.create({ data: { userId, amount: -amount, kind, label, reference } });
  });
}
