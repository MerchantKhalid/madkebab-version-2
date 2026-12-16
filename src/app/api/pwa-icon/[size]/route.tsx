import { ImageResponse } from "next/og";

const hex = (s: string | null) => (s && /^[0-9a-fA-F]{6}$/.test(s) ? `#${s}` : "#18181b");

/** Home-screen icon: brand colour with the restaurant's initials. */
export async function GET(req: Request, { params }: { params: { size: string } }) {
  const size = params.size === "512" ? 512 : params.size === "180" ? 180 : 192;
  const sp = new URL(req.url).searchParams;
  const text = (sp.get("t") ?? "").replace(/[^\p{L}\p{N}]/gu, "").slice(0, 2).toUpperCase() || "QR";
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: hex(sp.get("c")), color: "#fff", fontSize: size * 0.42, fontWeight: 800 }}>
        {text}
      </div>
    ),
    { width: size, height: size },
  );
}