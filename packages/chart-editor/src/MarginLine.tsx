import type { SaidMargin } from "@scholarkit/chart";
import { around, roundUp, ticksOf } from "@scholarkit/plots";

/** Where the real difference probably lies, beside no difference. The words beside it say the same. */
export function MarginLine({ margin }: { margin: SaidMargin }) {
  const { value, low, high, none, text, tick } = margin;
  // A step on both sides of 0, so that it lies in the picture and not at its end.
  const step = roundUp((Math.max(0, high) - Math.min(0, low)) / 5);
  const [from, to] = around(Math.min(-step, low), Math.max(step, high), 6);
  // Room beside the ends, so that a label there isn't cut off.
  const [start, end] = [from - (to - from) * 0.06, to + (to - from) * 0.06];
  const at = (one: number) => `${((one - start) / (end - start)) * 100}%`;
  const near = Math.abs(value) / (end - start) < 0.42;
  return (
    <div className="cht-margin" data-near={near || undefined} aria-hidden>
      <span className="cht-margin-none" style={{ left: at(0) }}>
        <em>{none}</em>
      </span>
      <b style={{ left: at(value) }}>{text}</b>
      <i className="cht-margin-zero" style={{ left: at(0) }} />
      <i
        className="cht-margin-bar"
        style={{ left: at(low), width: `calc(${at(high)} - ${at(low)})` }}
      />
      <i className="cht-margin-dot" style={{ left: at(value) }} />
      <span className="cht-margin-axis">
        {ticksOf(from, to, 6).map((one) => (
          <small key={one.at} style={{ left: at(one.at) }}>
            {tick(one.at)}
          </small>
        ))}
      </span>
    </div>
  );
}
