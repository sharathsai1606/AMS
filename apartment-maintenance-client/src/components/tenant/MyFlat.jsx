import { useAuth } from "../../context/AuthContext";
import useFetch from "../../hooks/useFetch";
import { Card, EmptyState, ErrorState, PageHeader, Skeleton } from "../ui";
import { date, money } from "../../utils/format";

export default function MyFlat() {
  const { features } = useAuth();
  const { data, error, reload } = useFetch("/payments/rent-schedule");
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return <Skeleton />;
  const t = data.tenancy;

  return (
    <>
      <PageHeader title="My Flat" subtitle="Your tenancy details" />
      {!t ? (
        <Card><EmptyState title="No flat assigned yet">Your owner or the administrator will set up your tenancy.</EmptyState></Card>
      ) : (
        <div className="grid">
          <Card title={`Flat ${t.flat}`}>
            <dl className="details">
              <div><dt>Floor</dt><dd>{t.property.floor}</dd></div>
              {features.rent && (
                <>
                  <div><dt>Monthly rent</dt><dd>{money(t.rent)}</dd></div>
                  <div><dt>Rent due day</dt><dd>Day {t.dueDay} of each month</dd></div>
                </>
              )}
              <div><dt>Tenancy since</dt><dd>{date(t.startDate)}</dd></div>
              <div><dt>Details</dt><dd>{t.property.details || "—"}</dd></div>
            </dl>
          </Card>
          <Card title="Your owner">
            <dl className="details">
              <div><dt>Name</dt><dd>{t.owner?.name || "—"}</dd></div>
              <div><dt>Email</dt><dd>{t.owner?.email || "—"}</dd></div>
              <div><dt>Phone</dt><dd>{t.owner?.phone || "—"}</dd></div>
            </dl>
          </Card>
        </div>
      )}
    </>
  );
}
