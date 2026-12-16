"use client";
import { useFormState } from "react-dom";
import { giveOffer, type GiveResult } from "./actions";

export function GiveForm({ offers }: { offers: { id: string; name: string; percent: number }[] }) {
  const [s, action] = useFormState(giveOffer, {} as GiveResult);
  return (
    <form action={action} className="card grid gap-3 sm:grid-cols-4">
      <div className="sm:col-span-4"><h2>Give an offer to a customer</h2><p className="text-sm text-zinc-500">Reward a regular: pick an offer and enter their email or phone.</p></div>
      <div className="sm:col-span-2"><label className="label">Customer email or phone (+48…)</label><input name="who" required className="input" /></div>
      <div><label className="label">Offer</label><select name="offerId" className="input">{offers.map((o) => <option key={o.id} value={o.id}>{o.name} ({o.percent}%)</option>)}</select></div>
      <div className="flex items-end"><button className="btn btn-primary">Give offer</button></div>
      {s.message && <p className={`text-sm sm:col-span-4 ${s.ok ? "text-emerald-600" : "text-red-600"}`}>{s.message}</p>}
    </form>
  );
}
