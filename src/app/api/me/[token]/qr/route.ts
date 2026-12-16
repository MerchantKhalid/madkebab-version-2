import QRCode from "qrcode";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { appUrl } from "@/lib/utils";

export const dynamic = "force-dynamic";

/** The customer's personal member QR as a PNG (for "Save QR image"). The profile token is the secret. */
export async function GET(_req: Request, { params }: { params: { token: string } }) {
  const c = await db.customer.findUnique({ where: { profileToken: params.token }, select: { profileToken: true, deletedAt: true } });
  if (!c || c.deletedAt) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const png = await QRCode.toBuffer(`${appUrl()}/me/${c.profileToken}`, { width: 800, margin: 3, errorCorrectionLevel: "M" });
  return new NextResponse(new Uint8Array(png), {
    headers: {
      "content-type": "image/png",
      "content-disposition": `attachment; filename="my-member-qr.png"`,
      "cache-control": "private, no-store",
    },
  });
}