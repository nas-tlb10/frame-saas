import "server-only";
import { findPack, grantCredits } from "./credits";
import { stripe } from "./stripe";

/**
 * Credits a paid Checkout Session exactly once. Called by the webhook and by
 * the success redirect (so it also works locally without `stripe listen`).
 */
export async function fulfillCheckout(sessionId: string) {
  const session = await stripe().checkout.sessions.retrieve(sessionId);
  if (session.payment_status !== "paid") return false;
  const pack = findPack(session.metadata?.packId ?? "");
  const userId = session.metadata?.userId;
  if (!pack || !userId) return false;
  try {
    await grantCredits(userId, pack.credits, "purchase", `Pack ${pack.label} · ${pack.credits} crédits`, `stripe:${session.id}`);
  } catch {
    // Unique reference: already credited.
  }
  return true;
}
