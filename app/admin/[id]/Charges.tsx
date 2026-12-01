import { connection } from "next/server";
import { supabaseForUser } from "@/lib/supabase/server";
import { listCharges } from "@/lib/chargeServer";
import { chargeCents } from "@/lib/charges";
import { formatMoney } from "@/lib/pricing";
import { addCharge, deleteCharge } from "../chargeActions";

// Materials and fees on a job: lab samples, a trip fee, anything else. They add to the balance.
// `back` is the part of the page to land on after a change, so the bill is the next thing you see.
export default async function Charges({ id, locked, open, back = "charges" }: { id: string; locked: boolean; open: boolean; back?: "invoice" | "charges" }) {
  await connection();
  const supabase = await supabaseForUser();
  const charges = await listCharges(supabase, id);
  const hidden = (preset: string) => (
    <>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="back" value={back} />
      <input type="hidden" name="preset" value={preset} />
    </>
  );
  return (
    <details className="adm-group" id="charges" open={open || charges.length > 0 || undefined}>
      <summary>Add to the invoice <span className="v">{charges.length ? `${charges.length} added` : "nothing added"}</span></summary>
      {charges.map((c) => (
        <div key={c.id} className="adm-note">
          {c.description}{c.qty !== 1 ? ` (${c.qty} x ${formatMoney(c.unit_cents)})` : ""}: <strong>{formatMoney(chargeCents(c))}</strong>
          {!locked && (
            <form action={deleteCharge}>
              <input type="hidden" name="id" value={id} />
              <input type="hidden" name="back" value={back} />
              <input type="hidden" name="row" value={c.id} />
              <button className="adm-quiet" type="submit">Remove</button>
            </form>
          )}
        </div>
      ))}
      {!locked && (
        <>
          <form action={addCharge} className="adm-row" style={{ alignItems: "end" }}>
            {hidden("sample")}
            <div className="adm-field">
              <label htmlFor={`qty-${back}`}>Lab samples ($85 each)</label>
              <input id={`qty-${back}`} name="qty" defaultValue="1" inputMode="numeric" />
            </div>
            <button className="adm-btn wide" type="submit">Add samples</button>
          </form>
          <form action={addCharge}>
            {hidden("trip")}
            <button className="adm-btn wide" type="submit">Add trip fee ($350)</button>
          </form>
          <details className="adm-sub">
            <summary>Something else</summary>
            <form action={addCharge} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              {hidden("other")}
              <div className="adm-field">
                <label htmlFor={`desc-${back}`}>What is it</label>
                <input id={`desc-${back}`} name="description" maxLength={120} />
              </div>
              <div className="adm-field">
                <label htmlFor={`price-${back}`}>Price ($)</label>
                <input id={`price-${back}`} name="price" inputMode="decimal" />
              </div>
              <button className="adm-btn wide" type="submit">Add to the invoice</button>
            </form>
          </details>
        </>
      )}
    </details>
  );
}
