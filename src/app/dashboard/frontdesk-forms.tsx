"use client";
import { useState, useTransition } from "react";
import { useFormState, useFormStatus } from "react-dom";
import { frontDeskLookup, frontDeskRedeem, frontDeskVisit, type FormResult, type Lookup } from "./actions";
import { computeDiscount } from "@/lib/discount";
import { QrScanner } from "./qr-scanner";

function Btn({ children, primary }: { children: React.ReactNode; primary?: boolean }) {
  const { pending } = useFormStatus();
  return <button disabled={pending} className={`btn ${primary ? "btn-primary" : ""}`}>{pending ? "…" : children}</button>;
}
function Msg({ s }: { s: FormResult }) { return s.message ? <p className={`mt-3 text-sm ${s.ok ? "text-emerald-600" : "text-red-600"}`}>{s.message}</p> : null; }

const extractCode = (t: string) => { const x = t.trim(); try { const u = new URL(x); return u.pathname.split("/").filter(Boolean).pop()!.toUpperCase(); } catch { return x.toUpperCase(); } };

export function RedeemForm({ locations, currency }: { locations: { id: string; name: string }[]; currency: string }) {
  const money = (n: number) => new Intl.NumberFormat("pl-PL", { style: "currency", currency }).format(n);
  const [code, setCode] = useState("");
  const [scan, setScan] = useState(false);
  const [lookup, setLookup] = useState<Lookup | null>(null);
  const [bill, setBill] = useState("");
  const [eligible, setEligible] = useState("");
  const [loc, setLoc] = useState("");
  const [res, setRes] = useState<FormResult>({});
  const [busy, start] = useTransition();

  const check = (c: string) => { setRes({}); setLookup(null); if (c.length >= 4) start(async () => setLookup(await frontDeskLookup(c))); };
  const reset = () => { setCode(""); setLookup(null); setBill(""); setEligible(""); };

  const cp = lookup?.valid ? lookup.coupon : null;
  const billN = Number(bill) || 0;
  const base = cp?.eligibleCategories.length && eligible ? Math.min(Number(eligible) || 0, billN) : billN;
  const disc = cp ? computeDiscount(cp.type, cp.discountValue, cp.maxBill ? Math.min(base, cp.maxBill) : base) : null;
  const belowMin = !!cp && billN < cp.minSpend;

  return (
    <div className="card space-y-4">
      <h2>Scan customer's coupon</h2>
      {scan ? <QrScanner onClose={() => setScan(false)} onCode={(t) => { const c = extractCode(t); setScan(false); setCode(c); check(c); }} />
        : <button type="button" className="btn btn-primary w-full !py-4 text-base" onClick={() => { setRes({}); setScan(true); }}>📷 Scan QR code</button>}
      <div className="flex gap-2">
        <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} className="input font-mono uppercase" placeholder="…or type the code, e.g. WLC-XXXXXXXX" />
        <button type="button" className="btn" disabled={busy} onClick={() => check(code.trim())}>Check</button>
      </div>
      {lookup && !lookup.valid && <p className="text-sm text-red-600">❌ {lookup.reason}</p>}
      {cp && (
        <div className="space-y-3 rounded-lg border border-emerald-300 bg-emerald-50 p-4 dark:border-emerald-800 dark:bg-emerald-950/30">
          <p className="text-lg font-semibold">✅ {cp.title}</p>
          <p className="text-sm">{cp.customer}{cp.eligibleCategories.length ? ` · applies to: ${cp.eligibleCategories.join(", ")}` : " · applies to the whole bill"}{cp.minSpend > 0 ? ` · min. spend ${money(cp.minSpend)}` : ""}</p>
          <div className="grid gap-3 sm:grid-cols-3">
            <div><label className="label">Bill total ({currency})</label><input value={bill} onChange={(e) => setBill(e.target.value)} type="number" step="0.01" min="0" inputMode="decimal" className="input" placeholder="0.00" /></div>
            {cp.eligibleCategories.length > 0 && <div><label className="label">Eligible items total</label><input value={eligible} onChange={(e) => setEligible(e.target.value)} type="number" step="0.01" min="0" inputMode="decimal" className="input" placeholder={bill || "0.00"} /></div>}
            <div><label className="label">Branch</label><select value={loc} onChange={(e) => setLoc(e.target.value)} className="input"><option value="">—</option>{locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select></div>
          </div>
          {billN > 0 && (belowMin ? <p className="text-sm font-medium text-red-600">Bill is below the minimum spend ({money(cp.minSpend)}).</p>
            : disc !== null ? <p className="text-xl font-bold">Discount {money(disc)} → customer pays {money(billN - disc)}</p>
            : <p className="font-medium">Give the customer: {cp.title}</p>)}
          <button type="button" className="btn btn-primary w-full !py-3" disabled={busy || billN <= 0 || belowMin}
            onClick={() => { const fd = new FormData(); fd.set("code", cp.code); fd.set("bill", bill); if (eligible) fd.set("eligible", eligible); fd.set("locationId", loc); start(async () => { const r = await frontDeskRedeem(fd); setRes(r); if (r.ok) reset(); }); }}>
            {busy ? "…" : "Redeem & record visit"}</button>
        </div>
      )}
      {res.message && <p className={`text-sm font-medium ${res.ok ? "text-emerald-600" : "text-red-600"}`}>{res.message}</p>}
    </div>
  );
}
export function VisitForm({ locations }: { locations: { id: string; name: string }[] }) {
  const [s, action] = useFormState(frontDeskVisit, {} as FormResult);
  return (
    <form action={action} className="card space-y-3">
      <h2>Record a visit (no coupon)</h2>
      <div className="grid gap-3 sm:grid-cols-3">
        <div><label className="label">Customer email / phone / referral code</label><input name="who" required className="input" /></div>
        <div><label className="label">Amount spent</label><input name="amount" type="number" step="0.01" min="0" required className="input" /></div>
        <div><label className="label">Location</label><select name="locationId" className="input"><option value="">—</option>{locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select></div>
      </div>
      <Btn primary>Confirm visit</Btn><Msg s={s} />
    </form>
  );
}
