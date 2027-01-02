import { Badge, EmptyState } from "../ui";
import { date, money } from "../../utils/format";

/** One tile per month of the tenancy, newest last. */
export default function RentPaymentCalendar({ months }) {
  if (!months?.length) return <EmptyState title="No rent periods yet" />;
  return (
    <div className="calendar">
      {months.slice(-12).map((m) => (
        <div key={m.period} className={`month month-${m.status}`}>
          <strong>{m.label}</strong>
          <span>{money(m.amount)}</span>
          <small className="muted">{m.status === "paid" ? `Paid ${date(m.paidAt)}` : `Due ${date(m.dueDate)}`}</small>
          <div><Badge value={m.status} /></div>
        </div>
      ))}
    </div>
  );
}
