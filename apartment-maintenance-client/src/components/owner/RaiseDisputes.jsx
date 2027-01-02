// Raise a dispute and follow its progress (owners and tenants).
import { useState } from "react";
import API, { clean } from "../../api/axios";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import useFetch from "../../hooks/useFetch";
import { Badge, Card, EmptyState, ErrorState, Form, PageHeader, Skeleton } from "../ui";
import DisputeCard from "../shared/DisputeCard";

export default function RaiseDisputes() {
  const { user } = useAuth();
  const toast = useToast();
  const [tab, setTab] = useState("disputes");
  const mine = useFetch("/disputes/my");
  const users = useFetch("/users/getAll");
  const flats = useFetch("/properties", { limit: 100 });
  const ownFlats = flats.data?.items || [];
  const list = mine.data?.[tab] || [];

  return (
    <>
      <PageHeader title={user.role === "owner" ? "Raise Disputes" : "Disputes"} subtitle="Formal disputes reviewed by the administrator" />
      <div className="split">
        <div className="stack">
          <div className="actions" role="tablist">
            <button type="button" role="tab" aria-selected={tab === "disputes"} className={`btn btn-sm ${tab === "disputes" ? "btn-primary" : "btn-secondary"}`} onClick={() => setTab("disputes")}>Your past disputes</button>
            <button type="button" role="tab" aria-selected={tab === "againstMe"} className={`btn btn-sm ${tab === "againstMe" ? "btn-primary" : "btn-secondary"}`} onClick={() => setTab("againstMe")}>Raised against you</button>
          </div>
          {mine.error && <ErrorState message={mine.error} onRetry={mine.reload} />}
          {!mine.data && !mine.error && <Skeleton />}
          {mine.data && list.length === 0 && <Card><EmptyState title={tab === "disputes" ? "No disputes raised yet" : "No disputes name you"} /></Card>}
          {list.map((d) => <DisputeCard key={d._id} dispute={d} onChanged={mine.reload} />)}
        </div>
        <Card title="Raise a dispute">
          {users.error ? (
            <EmptyState title="Not available yet">{users.error}</EmptyState>
          ) : !users.data || !flats.data ? (
            <Skeleton />
          ) : (
            <Form
              columns={1}
              resetOnSuccess
              submitLabel="Submit dispute"
              values={{ propertyId: ownFlats[0]?._id }}
              fields={[
                { name: "propertyId", label: "Your flat number", type: "select", disabled: ownFlats.length < 2, options: ownFlats.map((p) => [p._id, p.label]) },
                { name: "against", label: "Dispute against", type: "select", required: true, placeholder: "Select a resident", options: users.data.filter((u) => u._id !== user.id && u.role !== "admin").map((u) => [u._id, `${u.name} (${u.flatNumber})`]) },
                { name: "description", label: "Description", type: "textarea", required: true },
              ]}
              onSubmit={async (values) => {
                await API.post("/disputes", clean(values));
                toast.success("Dispute submitted");
                mine.reload();
              }}
            />
          )}
        </Card>
      </div>
    </>
  );
}
