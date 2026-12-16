import { db } from "./db";
import { issueCoupon } from "./coupons";
import { addDays } from "./utils";

/** Change your loyalty rule here. */
export const SPEND_RULE = {
  target: 100,      // zł the customer must spend...
  windowDays: 10,   // ...within this many days
  percent: 50,      // reward discount (50 or 100)
  maxBill: 200,     // discount applies to at most this much of one bill (zł)
  validDays: 30,    // days to use the reward
};
const PREFIX = "Mad Reward";

export async function spendStatus(customerId: string) {
  const now = new Date();
  const last = await db.coupon.findFirst({ where: { customerId, source: "LOYALTY", title: { startsWith: PREFIX } }, orderBy: { createdAt: "desc" } });
  const windowStart = addDays(now, -SPEND_RULE.windowDays);
  const since = last && last.createdAt > windowStart ? last.createdAt : windowStart;
  const sum = await db.visit.aggregate({ where: { customerId, visitedAt: { gt: since } }, _sum: { amount: true } });
  const reward = last && last.status === "ACTIVE" && last.expiresAt > now ? last : null;
  const spent = Number(sum._sum.amount ?? 0);
  return { spent, left: Math.max(0, SPEND_RULE.target - spent), reward };
}

export async function grantSpendReward(restaurantId: string, customerId: string) {
  const s = await spendStatus(customerId);
  if (s.reward || s.left > 0) return;
  const { percent, maxBill, validDays } = SPEND_RULE;
  await issueCoupon(db, {
    restaurantId, customerId, type: "PERCENT", source: "LOYALTY", discountValue: percent, maxBill,
    title: `${PREFIX} ${percent}% OFF (up to ${maxBill} zł)`, expiresAt: addDays(new Date(), validDays),
  });
}
