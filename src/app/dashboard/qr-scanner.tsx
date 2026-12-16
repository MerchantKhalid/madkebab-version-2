"use client";
import { useEffect, useState } from "react";

/** Camera QR scanner (html5-qrcode). Needs HTTPS (or localhost) for camera access. */
export function QrScanner({ onCode, onClose }: { onCode: (text: string) => void; onClose: () => void }) {
  const [err, setErr] = useState("");
  useEffect(() => {
    let done = false;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let scanner: any;
    (async () => {
      try {
        const { Html5Qrcode } = await import("html5-qrcode");
        scanner = new Html5Qrcode("qr-reader");
        await scanner.start({ facingMode: "environment" }, { fps: 10, qrbox: { width: 240, height: 240 } }, (text: string) => { if (!done) { done = true; onCode(text); } }, () => {});
      } catch { setErr("Camera not available. Allow camera access (the site must use HTTPS), or type the code instead."); }
    })();
    return () => { done = true; if (scanner?.isScanning) scanner.stop().then(() => scanner.clear()).catch(() => {}); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div className="space-y-2">
      <div id="qr-reader" className="mx-auto w-full max-w-sm overflow-hidden rounded-lg" />
      {err && <p className="text-sm text-red-600">{err}</p>}
      <button type="button" className="btn" onClick={onClose}>Close camera</button>
    </div>
  );
}
