"use server";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { ADMINS, MANAGERS, requireSession } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { issueCoupon } from "@/lib/coupons";
import { normalizePhone, addDays } from "@/lib/utils";

export type GiveResult = { ok?: boolean; message?: string };
const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const refresh = () => revalidatePath("/dashboard", "layout");

export async function createOffer(fd: FormData) {
  const s = await requireSession(ADMINS);
  const percent = Math.round(Number(fd.get("percent")));
  if (!str(fd, "name") || !(percent >= 1 && percent <= 100)) return;
  const first = (await db.offer.count({ where: { restaurantId: s.restaurant.id, isWelcome: true, active: true } })) === 0;
  await db.offer.create({ data: {
    restaurantId: s.restaurant.id, name: str(fd, "name"), percent,
    validityDays: Math.max(1, Math.round(Number(fd.get("validityDays")) || 14)), minSpend: Math.max(0, Number(fd.get("minSpend")) || 0),
    categories: str(fd, "categories").split(",").map((x) => x.trim()).filter(Boolean), isWelcome: first,
  } });
  await audit(s.restaurant.id, s.user.id, "offer.created", "Offer", str(fd, "name"));
  refresh();
}
export async function toggleOffer(fd: FormData) {
  const s = await requireSession(ADMINS);
  const o = await db.offer.findFirst({ where: { id: str(fd, "id"), restaurantId: s.restaurant.id } });
  if (o) await db.offer.update({ where: { id: o.id }, data: { active: !o.active, ...(o.active ? { isWelcome: false } : {}) } });
  refresh();
}
export async function setWelcomeOffer(fd: FormData) {
  const s = await requireSession(ADMINS);
  const o = await db.offer.findFirst({ where: { id: str(fd, "id"), restaurantId: s.restaurant.id, active: true } });
  if (!o) return;
  await db.$transaction([
    db.offer.updateMany({ where: { restaurantId: s.restaurant.id }, data: { isWelcome: false } }),
    db.offer.update({ where: { id: o.id }, data: { isWelcome: true } }),
  ]);
  await audit(s.restaurant.id, s.user.id, "offer.welcome-set", "Offer", o.id);
  refresh();
}
/** Give an existing customer a coupon from an offer (e.g. a loyal regular gets 20%). */
export async function giveOffer(_: GiveResult, fd: FormData): Promise<GiveResult> {
  const s = await requireSession(MANAGERS);
  const o = await db.offer.findFirst({ where: { id: str(fd, "offerId"), restaurantId: s.restaurant.id, active: true } });
  if (!o) return { ok: false, message: "Choose an active offer" };
  const q = str(fd, "who").toLowerCase(), phone = normalizePhone(q);
  const c = await db.customer.findFirst({ where: { restaurantId: s.restaurant.id, deletedAt: null, OR: [{ email: q }, ...(phone ? [{ phone }] : [])] } });
  if (!c) return { ok: false, message: "❌ Customer not found (use their email or +48 phone)" };
  const coupon = await issueCoupon(db, { restaurantId: s.restaurant.id, customerId: c.id, type: "PERCENT", source: "MANUAL", title: o.name, discountValue: o.percent, eligibleCategories: o.categories, minSpend: Number(o.minSpend), expiresAt: addDays(new Date(), o.validityDays) });
  await audit(s.restaurant.id, s.user.id, "offer.given", "Coupon", coupon.id);
  refresh();
  return { ok: true, message: `✅ ${o.percent}% coupon created for ${c.fullName}. It appears in their "My coupons" page. Code: ${coupon.code}` };
}
