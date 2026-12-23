import { redirect } from "next/navigation";
import { settleFee, stripe } from "@/server/payments";
import { requireMember } from "@/server/viewer";

/** Stripe sends the browser back here. The payment is confirmed with Stripe itself, never from the address bar. */
export async function GET(request: Request) {
  const viewer = await requireMember("fees.pay");
  const provider = stripe();
  const id = new URL(request.url).searchParams.get("session_id") ?? "";
  let outcome = "error";
  if (provider && /^cs_test_\w+$/.test(id)) {
    try {
      const session = await provider.checkout.sessions.retrieve(id);
      const { feeId, institutionId, userId } = session.metadata ?? {};
      if (userId === viewer.id && institutionId === viewer.institutionId && feeId) {
        if (session.payment_status === "paid" && session.amount_total) {
          await settleFee({ feeId, institutionId, amount: session.amount_total / 100, method: "STRIPE_TEST", reference: session.id, recordedById: viewer.id });
          outcome = "success";
        } else outcome = "pending";
      }
    } catch (error) {
      console.error("Stripe confirmation failed", error instanceof Error ? error.message : "unknown error");
    }
  }
  redirect(`/fees?payment=${outcome}`);
}
