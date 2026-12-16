import { requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { eur } from "@/lib/utils";
import { createOffer, setWelcomeOffer, toggleOffer } from "./actions";
import { GiveForm } from "./give-form";

export const dynamic = "force-dynamic";
export default async function Offers() {
  const s = await requireSession();
  const cur = s.restaurant.currency;
  const offers = await db.offer.findMany({ where: { restaurantId: s.restaurant.id }, orderBy: [{ active: "desc" }, { createdAt: "asc" }] });
  const admin = s.role === "OWNER" || s.role === "ADMIN", manager = admin || s.role === "MANAGER";
  const active = offers.filter((o) => o.active);
  return (
    <>
      <div><h1>Offers</h1><p className="text-sm text-zinc-500">Create the discounts you want to give (10%, 20%…). The <b>welcome offer</b> is given automatically to every new customer who registers by QR code. At the till, staff scan the customer's coupon in <b>Front desk</b>.</p></div>
      <div className="card overflow-x-auto !p-0"><table className="tbl"><thead><tr><th>Offer</th><th>Discount</th><th>Valid for</th><th>Min. spend</th><th>Applies to</th><th>Status</th><th /></tr></thead><tbody>
        {offers.length === 0 && <tr><td colSpan={7} className="text-zinc-500">No offers yet. Create your first one below.</td></tr>}
        {offers.map((o) => <tr key={o.id}>
          <td className="font-medium">{o.name}</td><td>{o.percent}%</td><td>{o.validityDays} days</td><td>{Number(o.minSpend) > 0 ? eur(o.minSpend, cur) : "—"}</td><td>{o.categories.length ? o.categories.join(", ") : "Whole bill"}</td>
          <td>{!o.active ? <span className="badge badge-red">OFF</span> : o.isWelcome ? <span className="badge badge-green">WELCOME OFFER</span> : <span className="badge badge-amber">ON</span>}</td>
          <td className="flex gap-1">{admin && o.active && !o.isWelcome && <form action={setWelcomeOffer}><input type="hidden" name="id" value={o.id} /><button className="btn !px-2 !py-1 text-xs">Use as welcome offer</button></form>}
            {admin && <form action={toggleOffer}><input type="hidden" name="id" value={o.id} /><button className="btn !px-2 !py-1 text-xs">{o.active ? "Turn off" : "Turn on"}</button></form>}</td></tr>)}
      </tbody></table></div>
      {admin && <form action={createOffer} className="card grid gap-3 sm:grid-cols-5">
        <h2 className="sm:col-span-5">New offer</h2>
        <div className="sm:col-span-2"><label className="label">Name (customer sees this)</label><input name="name" required className="input" placeholder="Welcome 10% off" /></div>
        <div><label className="label">Discount %</label><input name="percent" type="number" min="1" max="100" required className="input" placeholder="10" /></div>
        <div><label className="label">Valid for (days)</label><input name="validityDays" type="number" min="1" defaultValue="14" className="input" /></div>
        <div><label className="label">Min. spend ({cur})</label><input name="minSpend" type="number" min="0" step="0.01" defaultValue="0" className="input" /></div>
        <div className="sm:col-span-4"><label className="label">Only for these menu categories (optional, comma separated)</label><input name="categories" className="input" placeholder="Leave empty = whole bill" /></div>
        <div className="flex items-end"><button className="btn btn-primary">Create offer</button></div>
      </form>}
      {manager && active.length > 0 && <GiveForm offers={active.map((o) => ({ id: o.id, name: o.name, percent: o.percent }))} />}
    </>
  );
}
