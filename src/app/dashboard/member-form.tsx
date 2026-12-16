"use client";
import { useState, useTransition } from "react";
import { memberLookup, memberPurchase } from "./member-actions";
import { QrScanner } from "./qr-scanner";

type Member = NonNullable<Awaited<ReturnType<typeof memberLookup>>>;

export function MemberForm() {
  const [id, setId] = useState("");
  const [m, setM] = useState<Member | null>(null);
  const [scan, setScan] = useState(false);
  const [bill, setBill] = useState("");
  const [use, setUse] = useState(false);
  const [msg, setMsg] = useState("");
  const [busy, start] = useTransition();
  const find = (v: string) => { setId(v); setMsg(""); setM(null); setUse(false); start(async () => { const r = await memberLookup(v); setM(r); if (!r) setMsg("Customer not found"); }); };
  const n = Number(bill) || 0;
  const off = use && m?.reward ? Math.round(Math.min(n, m.reward.maxBill || n) * m.reward.percent) / 100 : 0;
  return (
    <div className="card space-y-3">
      <h2>Scan customer&apos;s personal QR</h2>
      {scan ? <QrScanner onClose={() => setScan(false)} onCode={(t) => { setScan(false); find(t); }} />
        : <button type="button" className="btn btn-primary w-full !py-4" onClick={() => setScan(true)}>📷 Scan member QR</button>}
      <div className="flex gap-2">
        <input className="input" placeholder="…or customer email" value={id} onChange={(e) => { setId(e.target.value); setM(null); }} />
        <button type="button" className="btn" disabled={busy || !id} onClick={() => find(id)}>Find</button>
      </div>
      {m && <>
        <p className="font-semibold">{m.name} · {m.email}</p>
        <p className="text-sm">{m.spent.toFixed(2)} / {m.target} zł in the last {m.days} days</p>
        {m.reward && <label className="flex gap-2 text-sm font-medium"><input type="checkbox" checked={use} onChange={(e) => setUse(e.target.checked)} />Use {m.reward.title}</label>}
        <input className="input" type="number" min="0" step="0.01" inputMode="decimal" placeholder="Bill total (zł)" value={bill} onChange={(e) => setBill(e.target.value)} />
        {n > 0 && <p className="text-xl font-bold">Customer pays {(n - off).toFixed(2)} zł</p>}
        <button type="button" className="btn btn-primary w-full" disabled={busy || n <= 0}
          onClick={() => start(async () => { const r = await memberPurchase(id, n, use); setMsg(r.message); if (r.ok) { setM(null); setId(""); setBill(""); setUse(false); } })}>Save purchase</button>
      </>}
      {msg && <p className="text-sm font-medium">{msg}</p>}
    </div>
  );
}
