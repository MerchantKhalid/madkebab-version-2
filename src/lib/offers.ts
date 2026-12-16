import type { Offer, Restaurant } from "@prisma/client";
import { db } from "./db";

/** The offer new customers get on registration. Falls back to the old restaurant-level welcome settings if no offer is set. */
export async function getWelcomeOffer(r: Restaurant) {
  const o = await db.offer.findFirst({ where: { restaurantId: r.id, isWelcome: true, active: true }, orderBy: { createdAt: "desc" } });
  if (o) return { title: o.name, percent: o.percent, validityDays: o.validityDays, minSpend: Number(o.minSpend), categories: o.categories };
  return { title: `${r.welcomePercent}% OFF`, percent: r.welcomePercent, validityDays: r.welcomeValidityDays, minSpend: Number(r.welcomeMinSpend), categories: r.welcomeCategories };
}
export const offerSummary = (o: Pick<Offer, "percent" | "categories">) => `${o.percent}% OFF${o.categories.length ? ` (${o.categories.join(", ")})` : " your bill"}`;
