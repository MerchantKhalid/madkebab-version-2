"use client";
import { useEffect, useState } from "react";

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

/** "Save QR image" + "Add to Home Screen" for the customer's personal QR. */
export default function SaveActions({ token }: { token: string }) {
  const [installEvt, setInstallEvt] = useState<InstallEvent | null>(null);
  const [ios, setIos] = useState(false);
  const [standalone, setStandalone] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    const ua = navigator.userAgent;
    setIos(/iPad|iPhone|iPod/.test(ua) || (ua.includes("Mac") && "ontouchend" in document));
    setStandalone(window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true);
    const h = (e: Event) => { e.preventDefault(); setInstallEvt(e as InstallEvent); };
    window.addEventListener("beforeinstallprompt", h);
    return () => window.removeEventListener("beforeinstallprompt", h);
  }, []);

  async function saveImage() {
    setMsg("");
    const url = `/api/me/${token}/qr`;
    try {
      const blob = await (await fetch(url)).blob();
      const file = new File([blob], "my-member-qr.png", { type: "image/png" });
      // On phones this opens the share sheet, which has "Save Image" / "Save to Photos".
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: "My member QR" });
        return;
      }
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob); a.download = "my-member-qr.png";
      document.body.appendChild(a); a.click(); a.remove();
      setMsg("Saved to your downloads.");
    } catch (e) {
      if ((e as Error)?.name === "AbortError") return; // user closed the share sheet
      setMsg("Couldn't save automatically. Press and hold the QR and choose Save Image, or take a screenshot.");
    }
  }

  async function install() {
    if (installEvt) { await installEvt.prompt(); setInstallEvt(null); return; }
    setShowHelp((v) => !v);
  }

  return (
    <div className="mt-3 space-y-2 text-left">
      <p className="rounded-lg bg-amber-50 p-2 text-center text-sm font-medium text-amber-900 dark:bg-amber-950 dark:text-amber-200">📸 Screenshot this, show it next time</p>
      <div className="flex gap-2">
        <button type="button" onClick={saveImage} className="btn btn-primary flex-1">⬇ Save QR image</button>
        {!standalone && <button type="button" onClick={install} className="btn flex-1">➕ Add to Home Screen</button>}
      </div>
      {msg && <p className="text-center text-xs text-zinc-500">{msg}</p>}
      {showHelp && !standalone && (
        <p className="rounded-lg bg-zinc-100 p-2 text-xs text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
          {ios
            ? "iPhone: open this page in Safari, tap the Share button (square with an arrow), then “Add to Home Screen”."
            : "Android: tap the ⋮ menu in your browser, then “Add to Home screen” (or “Install app”)."}
          {" "}It opens in one tap, no login needed.
        </p>
      )}
    </div>
  );
}