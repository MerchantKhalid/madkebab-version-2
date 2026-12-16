import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

const hex = (s: string) => (/^#[0-9a-fA-F]{6}$/.test(s) ? s.slice(1) : "18181b");

/** Per-customer web app manifest: the home-screen icon opens straight to their member QR page. */
export async function GET(_req: Request, { params }: { params: { token: string } }) {
  const c = await db.customer.findUnique({ where: { profileToken: params.token }, include: { restaurant: true } });
  if (!c || c.deletedAt) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const r = c.restaurant;
  const initials = encodeURIComponent(r.name.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase());
  const icon = (n: number) => `/api/pwa-icon/${n}?c=${hex(r.brandColor)}&t=${initials}`;
  const start = `/me/${c.profileToken}`;
  return NextResponse.json(
    {
      name: `${r.name} card`,
      short_name: r.name.slice(0, 12),
      id: start,
      start_url: start,
      scope: start,
      display: "standalone",
      background_color: "#ffffff",
      theme_color: r.brandColor,
      icons: [
        { src: icon(192), sizes: "192x192", type: "image/png", purpose: "any" },
        { src: icon(512), sizes: "512x512", type: "image/png", purpose: "any" },
      ],
    },
    { headers: { "content-type": "application/manifest+json", "cache-control": "private, no-store" } },
  );
}