import type { CouponType } from "@prisma/client";

/** Money value of a coupon on `base`. Only PERCENT and FIXED have one; other types return null (staff hand over the item). Pure, safe for client + server. */
export function computeDiscount(type: CouponType | string, value: unknown, base: number): number | null {
  if (type === "PERCENT") return Math.round(base * Number(value)) / 100;
  if (type === "FIXED") return Math.min(Number(value), base);
  return null;
}
