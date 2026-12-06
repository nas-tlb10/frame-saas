import { NextResponse } from "next/server";
import { apiUser, handle, HttpError } from "@/lib/api";
import { findPack, grantCredits } from "@/lib/credits";
import { stripe, stripeEnabled } from "@/lib/stripe";

export const POST = handle(async (req: Request) => {
  const user = await apiUser();
  const { packId } = await req.json();
  const pack = findPack(String(packId));
  if (!pack) throw new HttpError(400, "Pack inconnu");
  const appUrl = process.env.APP_URL || "http://localhost:3000";

  if (!stripeEnabled()) {
    // Local demo mode: no payment provider configured.
    if (process.env.NODE_ENV === "production") throw new HttpError(503, "Paiement non configuré");
    await grantCredits(user.id, pack.credits, "purchase", `Pack ${pack.label} (démo, sans paiement)`);
    return NextResponse.json({ url: `${appUrl}/credits?demo=1` });
  }

  const session = await stripe().checkout.sessions.create({
    mode: "payment",
    customer_email: user.email,
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: "eur",
          unit_amount: pack.price,
          product_data: { name: `Frame — ${pack.credits} crédits`, description: pack.note },
        },
      },
    ],
    metadata: { userId: user.id, packId: pack.id },
    success_url: `${appUrl}/credits?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${appUrl}/credits?canceled=1`,
  });
  return NextResponse.json({ url: session.url });
});
