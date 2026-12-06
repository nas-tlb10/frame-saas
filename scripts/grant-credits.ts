// Usage: npm run credits:grant -- email@exemple.com 100
import "dotenv/config";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const [email, amountArg] = process.argv.slice(2);
const amount = Number(amountArg);

async function main() {
  if (!email || !Number.isInteger(amount)) throw new Error("Usage: npm run credits:grant -- <email> <montant>");
  const user = await prisma.user.findUniqueOrThrow({ where: { email } });
  await prisma.$transaction([
    prisma.creditTransaction.create({ data: { userId: user.id, amount, kind: "admin", label: "Ajustement manuel" } }),
    prisma.user.update({ where: { id: user.id }, data: { credits: { increment: amount } } }),
  ]);
  const after = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
  console.log(`${email} : ${after.credits} crédits`);
}

main().finally(() => prisma.$disconnect());
