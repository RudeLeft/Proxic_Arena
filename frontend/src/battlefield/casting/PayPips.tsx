// The circles of a cost, at a card's foot.

import { symbolUrl } from "../card/ManaCost";
import { litShadow, type PayPip } from "./manaBalls";

/** The board fills its container and lays itself out for that size. */
/**
 * Spec 0062 -- every symbol of the cost being paid for an ability or trigger,
 * each lit as it is paid, in that mana's colour. Spec 0254 (Decision 120) --
 * small circles under its own card, a casting spell's cost row (no words),
 * and a generic circle shows the symbol of the mana that paid it (a Forest's
 * tree) and keeps it; unpaid, it stays a dim grey circle.
 */
export function PayPips({ pips }: { pips: readonly PayPip[] }) {
  return (
    <span className="bf-owe-pips">
      {pips.map((pip, i) => {
        const shown = pip.generic ? (pip.paid ? pip.colour : undefined) : pip.symbol;
        const url = shown ? symbolUrl(shown) : undefined;
        const className = `bf-owe-pip${url ? "" : " bf-owe-pip-generic"}${pip.paid ? " bf-owe-pip-paid" : ""}`;
        const style = pip.paid && pip.colour ? { boxShadow: litShadow(pip.colour) } : undefined;
        const data = {
          "data-ball": pip.ball,
          "data-paid-by": pip.paid ? (pip.colour ?? "") : undefined,
        };
        return url ? (
          <img key={i} className={className} src={url} alt="" style={style} {...data} />
        ) : (
          <span key={i} className={className} style={style} {...data}>
            {pip.generic ? "" : pip.symbol}
          </span>
        );
      })}
    </span>
  );
}
