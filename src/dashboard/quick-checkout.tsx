"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { quickLookup, quickCheckout, type QuickCustomer, type QuickResult } from "./quick-actions";
import { computeDiscount } from "@/lib/discount";
import { QrScanner } from "./qr-scanner";

export function QuickCheckout({ locations, currency }: { locations: { id: string; name: string }[]; currency: string }) {
  const money = (n: number) => new Intl.NumberFormat("pl-PL", { style: "currency", currency }).format(n);
  const [scan, setScan] = useState(true);   // camera opens automatically
  const [manual, setManual] = useState(false);
  const [q, setQ] = useState("");
  const [c, setC] = useState<QuickCustomer | null>(null);
  const [pick, setPick] = useState("");            // chosen coupon code, "" = no discount
  const [bill, setBill] = useState("");
  const [eligible, setEligible] = useState("");
  const [loc, setLoc] = useState(locations.length === 1 ? locations[0].id : "");
  const [res, setRes] = useState<QuickResult | null>(null);
  const [busy, start] = useTransition();
  const billRef = useRef<HTMLInputElement>(null);

  const find = (v: string) => {
    setRes(null); setC(null); setBill(""); setEligible(""); setPick("");
    start(async () => {
      const r = await quickLookup(v);
      if (!r.ok) { setRes({ ok: false, message: r.message }); return; }
      setC(r.customer);
      // Pre-select the scanned coupon, or the only coupon the customer has.
      setPick(r.customer.scannedCode ?? (r.customer.coupons.length === 1 ? r.customer.coupons[0].code : ""));
    });
  };
  useEffect(() => { if (c) billRef.current?.focus(); }, [c]);

  const cp = c?.coupons.find((x) => x.code === pick) ?? null;
  const n = Number(bill) || 0;
  const base = cp?.eligibleCategories.length && eligible ? Math.min(Number(eligible) || 0, n) : n;
  const disc = cp ? computeDiscount(cp.type, cp.discountValue, cp.maxBill ? Math.min(base, cp.maxBill) : base) : 0;
  const belowMin = !!cp && n > 0 && n < cp.minSpend;
  const pays = n - (disc ?? 0);

  const submit = () => {
    if (!c) return;
    const fd = new FormData();
    fd.set("customerId", c.customerId); fd.set("couponCode", pick); fd.set("bill", bill); fd.set("locationId", loc);
    if (eligible) fd.set("eligible", eligible);
    start(async () => { const r = await quickCheckout(fd); setRes(r); if (r.ok) { setC(null); setQ(""); setBill(""); setEligible(""); setPick(""); setManual(false); setScan(true); } });
  };

  return (
    <div className="card space-y-4">
      <h2>Scan the customer&apos;s QR</h2>
      {scan
        ? <QrScanner onClose={() => setScan(false)} onCode={(t) => { setScan(false); setQ(t); find(t); }} />
        : <button type="button" className="btn btn-primary w-full !py-4 text-base" onClick={() => { setRes(null); setScan(true); }}>📷 Scan next customer</button>}
      {!c && !manual && <button type="button" className="text-sm text-zinc-500 underline" onClick={() => { setScan(false); setManual(true); }}>Can&apos;t scan? Find customer manually</button>}
      {!c && manual && (
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); find(q); }}>
          <input value={q} onChange={(e) => setQ(e.target.value)} className="input" placeholder="Email / phone / coupon code" />
          <button className="btn" disabled={busy || !q.trim()}>Find</button>
        </form>
      )}

      {c && (
        <form className="space-y-4 rounded-lg border border-emerald-300 bg-emerald-50 p-4 dark:border-emerald-800 dark:bg-emerald-950/30" onSubmit={(e) => { e.preventDefault(); if (n > 0 && !belowMin) submit(); }}>
          <div>
            <p className="text-lg font-semibold">{c.name}</p>
            <p className="text-sm text-zinc-600 dark:text-zinc-400">{c.spent.toFixed(2)} / {c.target} zł in the last {c.days} days</p>
          </div>

          {c.coupons.length > 0 && (
            <div className="space-y-2">
              <p className="label">Discount</p>
              {c.coupons.map((x) => (
                <label key={x.code} className="flex items-start gap-2 text-sm">
                  <input type="radio" name="coupon" checked={pick === x.code} onChange={() => setPick(x.code)} className="mt-1" />
                  <span><b>{x.title}</b>{x.minSpend > 0 ? ` · min. ${money(x.minSpend)}` : ""}{x.eligibleCategories.length ? ` · only: ${x.eligibleCategories.join(", ")}` : ""}</span>
                </label>
              ))}
              <label className="flex items-start gap-2 text-sm">
                <input type="radio" name="coupon" checked={pick === ""} onChange={() => setPick("")} className="mt-1" />
                <span>No discount</span>
              </label>
            </div>
          )}

          <div>
            <label className="label">Amount spent ({currency})</label>
            <input ref={billRef} value={bill} onChange={(e) => setBill(e.target.value)} type="number" step="0.01" min="0" inputMode="decimal" className="input !py-4 text-2xl" placeholder="0.00" />
          </div>

          {cp && cp.eligibleCategories.length > 0 && (
            <div>
              <label className="label">Only eligible items total (optional)</label>
              <input value={eligible} onChange={(e) => setEligible(e.target.value)} type="number" step="0.01" min="0" inputMode="decimal" className="input" placeholder={bill || "0.00"} />
            </div>
          )}
          {locations.length > 1 && (
            <div>
              <label className="label">Branch</label>
              <select value={loc} onChange={(e) => setLoc(e.target.value)} className="input"><option value="">—</option>{locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select>
            </div>
          )}

          {n > 0 && (belowMin
            ? <p className="text-sm font-medium text-red-600">Below the minimum spend ({money(cp!.minSpend)}). Choose “No discount” or enter a higher amount.</p>
            : <p className="text-2xl font-bold">{cp && disc !== null && disc > 0 ? `Discount ${money(disc)} → ` : ""}Customer pays {money(pays)}</p>)}
          {cp && disc === null && n > 0 && !belowMin && <p className="font-medium">Also give the customer: {cp.title}</p>}

          <button className="btn btn-primary w-full !py-4 text-base" disabled={busy || n <= 0 || belowMin}>{busy ? "…" : "Confirm"}</button>
        </form>
      )}

      {res && <p className={`text-base font-medium ${res.ok ? "text-emerald-600" : "text-red-600"}`}>{res.message}</p>}
    </div>
  );
}
