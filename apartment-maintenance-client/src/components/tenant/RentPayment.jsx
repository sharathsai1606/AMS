import { useState } from "react";
import { Link } from "react-router-dom";
import { PayPalButtons, PayPalScriptProvider } from "@paypal/react-paypal-js";
import { Info } from "lucide-react";
import API, { errorMessage } from "../../api/axios";
import { useToast } from "../../context/ToastContext";
import useFetch from "../../hooks/useFetch";
import { Card, EmptyState, ErrorState, PageHeader, Skeleton, StatCard } from "../ui";
import RentPaymentCalendar from "./RentPaymentCalendar";
import { date, money } from "../../utils/format";

function Checkout({ month, config, onPaid }) {
  const toast = useToast();
  const usd = config.currency === "INR" ? month.amount : month.amount / config.inrPerUnit;
  return (
    <div className="stack">
      <p>
        Paying <strong>{month.label}</strong>: {money(month.amount)}
        <span className="muted"> (charged as about {config.currency} {usd.toFixed(2)}{config.mode === "sandbox" ? ", PayPal sandbox" : ""})</span>
      </p>
      <PayPalScriptProvider options={{ clientId: config.clientId, currency: config.currency, intent: "capture", components: "buttons" }}>
        <PayPalButtons
          key={month.period}
          style={{ layout: "vertical", label: "paypal" }}
          // The server works out the amount; the browser only says which month.
          createOrder={async () => {
            try {
              return (await API.post("/paypal/create-order", { period: month.period })).data.orderID;
            } catch (err) {
              toast.error(errorMessage(err));
              throw err;
            }
          }}
          onApprove={async ({ orderID }) => {
            try {
              const res = await API.post("/paypal/capture-order", { orderID });
              if (res.data.status === "success") toast.success("Payment received. Thank you.");
              else toast.success("Payment is processing. We will update you.");
              onPaid();
            } catch (err) {
              toast.error(errorMessage(err));
              onPaid();
            }
          }}
          onCancel={({ orderID }) =>
            API.post("/paypal/cancel-order", { orderID })
              .then(() => toast.error("Payment cancelled"))
              .catch((err) => toast.error(errorMessage(err)))
          }
          onError={() => toast.error("PayPal could not process the payment. Please try again.")}
        />
      </PayPalScriptProvider>
    </div>
  );
}

export default function RentPayment() {
  const schedule = useFetch("/payments/rent-schedule");
  const config = useFetch("/paypal/config");
  const [selected, setSelected] = useState("");

  if (schedule.error) return <ErrorState message={schedule.error} onRetry={schedule.reload} />;
  if (!schedule.data) return <Skeleton rows={5} />;
  const { tenancy, months } = schedule.data;
  if (!tenancy) {
    return (
      <>
        <PageHeader title="Rent Payments" />
        <Card><EmptyState title="No active tenancy">Rent appears here once your flat is set up.</EmptyState></Card>
      </>
    );
  }

  const unpaid = months.filter((m) => m.status !== "paid");
  const month = unpaid.find((m) => m.period === selected) || unpaid[0];

  return (
    <>
      <PageHeader title="Rent Payments" subtitle={`Flat ${tenancy.flat}`} actions={<Link to="/tenant-dashboard/payments" className="btn btn-secondary">Payment history</Link>} />
      <div className="stats">
        <StatCard label="Monthly rent" value={money(tenancy.rent)} />
        <StatCard label="Next due date" value={month ? date(month.dueDate) : "Nothing due"} />
        <StatCard label="Pending amount" value={money(unpaid.reduce((s, m) => s + m.amount, 0))} hint={`${unpaid.length} month(s)`} />
      </div>
      <Card title="Pay rent">
        {!month ? (
          <p>Your rent is paid up. Thank you.</p>
        ) : config.data && !config.data.configured ? (
          <div className="notice"><Info size={18} /> <span>Online payment has not been set up yet. Please pay your owner directly.</span></div>
        ) : config.data ? (
          <div className="stack">
            {unpaid.length > 1 && (
              <label className="field">
                <span>Month to pay</span>
                <select value={month.period} onChange={(e) => setSelected(e.target.value)}>
                  {unpaid.map((m) => <option key={m.period} value={m.period}>{m.label}</option>)}
                </select>
              </label>
            )}
            <Checkout month={month} config={config.data} onPaid={schedule.reload} />
          </div>
        ) : config.error ? <ErrorState message={config.error} onRetry={config.reload} /> : <Skeleton />}
      </Card>
      <Card title="Rent payment calendar">
        <RentPaymentCalendar months={months} />
      </Card>
    </>
  );
}
