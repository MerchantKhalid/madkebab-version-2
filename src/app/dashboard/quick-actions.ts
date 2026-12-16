"use server";
import { revalidatePath } from "next/cache";
import { requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { rateLimit } from "@/lib/ratelimit";
import { redeemCoupon, validateCoupon } from "@/lib/coupons";
import { computeDiscount } from "@/lib/discount";
import { recordVisit } from "@/lib/visits";
import { spendStatus, SPEND_RULE } from "@/lib/spend-reward";
import { normalizePhone } from "@/lib/utils";

export type QuickCoupon = { code: string; title: string; type: string; discountValue: number; minSpend: number; eligibleCategories: string[]; maxBill: number; expiresAt: string };
export type QuickCustomer = {
  customerId: string; name: string; email: string;
  spent: number; target: number; days: number;
  coupons: QuickCoupon[]; scannedCode: string | null;
};
export type QuickLookup = { ok: true; customer: QuickCustomer } | { ok: false; message: string };
export type QuickResult = { ok: boolean; message: string };

/** One scan/type box for everything: member QR, coupon QR/code, email, phone or referral code. */
export async function quickLookup(scanned: string): Promise<QuickLookup> {
  const s = await requireSession();
  if (!rateLimit(`quick:${s.restaurant.id}`, 120, 60_000)) return { ok: false, message: "Too many requests, wait a moment" };
  const raw = scanned.trim();
  if (!raw) return { ok: false, message: "Scan a QR code or type email / phone / code" };
  const last = raw.split("?")[0].split("/").filter(Boolean).pop() ?? raw;
  const rid = s.restaurant.id;

  let scannedCode: string | null = null;
  let customerId: string | null = null;

  const byCoupon = await db.coupon.findFirst({ where: { restaurantId: rid, code: last.toUpperCase() }, select: { code: true, customerId: true } });
  if (byCoupon) { customerId = byCoupon.customerId; scannedCode = byCoupon.code; }
  else {
    const phone = normalizePhone(raw);
    const c = await db.customer.findFirst({
      where: { restaurantId: rid, deletedAt: null, OR: [{ profileToken: last }, { email: raw.toLowerCase() }, { referralCode: raw.toUpperCase() }, ...(phone ? [{ phone }] : [])] },
      select: { id: true },
    });
    customerId = c?.id ?? null;
  }
  if (!customerId) return { ok: false, message: "Customer not found" };

  const customer = await db.customer.findFirst({ where: { id: customerId, restaurantId: rid, deletedAt: null } });
  if (!customer) return { ok: false, message: "Customer not found" };

  const now = new Date();
  const [st, coupons] = await Promise.all([
    spendStatus(customer.id),
    db.coupon.findMany({ where: { customerId: customer.id, restaurantId: rid, status: "ACTIVE", startsAt: { lte: now }, expiresAt: { gte: now } }, orderBy: { expiresAt: "asc" } }),
  ]);
  const usable = coupons.filter((c) => c.redemptionCount < c.maxRedemptions);

  // If a specific coupon was scanned but is not usable, say why instead of silently ignoring it.
  if (scannedCode && !usable.some((c) => c.code === scannedCode)) {
    const v = await validateCoupon(rid, scannedCode);
    if (!v.valid && usable.length === 0) return { ok: false, message: `❌ ${v.reason}` };
  }

  return {
    ok: true,
    customer: {
      customerId: customer.id, name: customer.fullName, email: customer.email ?? "",
      spent: st.spent, target: SPEND_RULE.target, days: SPEND_RULE.windowDays,
      scannedCode: scannedCode && usable.some((c) => c.code === scannedCode) ? scannedCode : null,
      coupons: usable.map((c) => ({
        code: c.code, title: c.title, type: c.type, discountValue: Number(c.discountValue), minSpend: Number(c.minSpend),
        eligibleCategories: c.eligibleCategories, maxBill: Number(c.maxBill ?? 0), expiresAt: c.expiresAt.toISOString(),
      })),
    },
  };
}

/** Records the purchase; applies the chosen coupon if any. Discount is always calculated on the server. */
export async function quickCheckout(fd: FormData): Promise<QuickResult> {
  const s = await requireSession();
  const rid = s.restaurant.id;
  const customerId = String(fd.get("customerId") ?? "");
  const couponCode = String(fd.get("couponCode") ?? "").trim();
  const bill = Number(fd.get("bill") ?? 0);
  const locationId = String(fd.get("locationId") ?? "") || undefined;
  if (!(bill > 0) || bill > 100000) return { ok: false, message: "Enter the amount the customer spent" };

  const customer = await db.customer.findFirst({ where: { id: customerId, restaurantId: rid, deletedAt: null } });
  if (!customer) return { ok: false, message: "Customer not found" };
  const money = (n: number) => new Intl.NumberFormat("pl-PL", { style: "currency", currency: s.restaurant.currency }).format(n);
  const done = () => revalidatePath("/dashboard", "layout");

  if (!couponCode) {
    await recordVisit({ restaurantId: rid, customerId: customer.id, amount: bill, source: "STAFF", staffId: s.staffId, locationId });
    done();
    return { ok: true, message: `✅ Saved. ${customer.fullName} pays ${money(bill)}.` };
  }

  const v = await validateCoupon(rid, couponCode, bill);
  if (!v.valid) return { ok: false, message: `❌ ${v.reason}` };
  if (v.coupon.customer.id !== customer.id) return { ok: false, message: "❌ This coupon belongs to another customer" };
  const eligibleRaw = fd.get("eligible");
  const eligible = eligibleRaw ? Math.min(Number(eligibleRaw) || 0, bill) : bill;
  const couponMaxBill = (v.coupon as typeof v.coupon & { maxBill?: number | null }).maxBill;
  const discount = computeDiscount(v.coupon.type, v.coupon.discountValue, Math.min(eligible, Number(couponMaxBill ?? eligible))) ?? 0;
  const paid = Math.round((bill - discount) * 100) / 100;
  const r = await redeemCoupon({ restaurantId: rid, code: v.coupon.code, amount: paid, billAmount: bill, discount, staffId: s.staffId, locationId });
  if (!r.ok) return { ok: false, message: `❌ ${r.reason}` };
  await recordVisit({ restaurantId: rid, customerId: customer.id, amount: paid, source: "STAFF", staffId: s.staffId, locationId, externalRef: `redeem:${r.redemption.id}` });
  done();
  return { ok: true, message: discount > 0 ? `✅ Done. Discount ${money(discount)} — ${customer.fullName} pays ${money(paid)}.` : `✅ Done. Give the customer: ${r.coupon.title}.` };
}