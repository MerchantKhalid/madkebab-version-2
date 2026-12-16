"use server";
import { revalidatePath } from "next/cache";
import { requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { redeemCoupon } from "@/lib/coupons";
import { computeDiscount } from "@/lib/discount";
import { recordVisit } from "@/lib/visits";
import { spendStatus, SPEND_RULE } from "@/lib/spend-reward";

async function find(restaurantId: string, scanned: string) {
  const token = scanned.trim().split("?")[0].split("/").filter(Boolean).pop() ?? "";
  return db.customer.findFirst({ where: { restaurantId, deletedAt: null, OR: [{ profileToken: token }, { email: token.toLowerCase() }] } });
}

export async function memberLookup(scanned: string) {
  const s = await requireSession();
  const c = await find(s.restaurant.id, scanned);
  if (!c) return null;
  const st = await spendStatus(c.id);
  return {
    name: c.fullName, email: c.email, spent: st.spent, target: SPEND_RULE.target, days: SPEND_RULE.windowDays,
    reward: st.reward ? { title: st.reward.title, percent: Number(st.reward.discountValue), maxBill: Number(st.reward.maxBill) } : null,
  };
}

export async function memberPurchase(scanned: string, bill: number, useReward: boolean) {
  const s = await requireSession();
  const c = await find(s.restaurant.id, scanned);
  if (!c || !(bill > 0) || bill > 100000) return { ok: false, message: "Check the customer and amount" };
  let paid = bill;
  let externalRef: string | undefined;
  if (useReward) {
    const { reward } = await spendStatus(c.id);
    if (!reward) return { ok: false, message: "No reward available" };
    const discount = computeDiscount(reward.type, reward.discountValue, Math.min(bill, Number(reward.maxBill ?? bill))) ?? 0;
    paid = Math.round((bill - discount) * 100) / 100;
    const r = await redeemCoupon({ restaurantId: s.restaurant.id, code: reward.code, amount: paid, billAmount: bill, discount, staffId: s.staffId });
    if (!r.ok) return { ok: false, message: r.reason };
    externalRef = `redeem:${r.redemption.id}`;
  }
  await recordVisit({ restaurantId: s.restaurant.id, customerId: c.id, amount: paid, source: "STAFF", staffId: s.staffId, externalRef });
  revalidatePath("/dashboard", "layout");
  return { ok: true, message: `Saved. ${c.fullName} pays ${paid.toFixed(2)} zł.` };
}
