import { Link } from "react-router-dom";
import API, { toFormData } from "../../api/axios";
import { useToast } from "../../context/ToastContext";
import { useAuth } from "../../context/AuthContext";
import useFetch from "../../hooks/useFetch";
import { Badge, Card, EmptyState, Form, PageHeader, Skeleton } from "../ui";
import { CATEGORIES, PRIORITIES } from "../shared/complaintOptions";
import { date, inputDate } from "../../utils/format";

export default function RaiseComplaint() {
  const { user } = useAuth();
  const toast = useToast();
  const { data, loading, reload } = useFetch("/complaints", { limit: 10 });

  return (
    <>
      <PageHeader title="Raise a complaint" subtitle={user.flatNumber ? `For flat ${user.flatNumber}` : "A flat must be linked to your account first"} />
      <div className="split">
        <Card title="New complaint">
          <Form
            resetOnSuccess
            submitLabel="Submit complaint"
            values={{ priority: "Low", category: "General", issueDate: inputDate(new Date()) }}
            fields={[
              { name: "title", label: "Title", required: true, full: true, placeholder: "Leaking tap, broken light…" },
              { name: "description", label: "Description", type: "textarea", required: true },
              { name: "category", label: "Category", type: "select", options: CATEGORIES },
              { name: "priority", label: "Priority", type: "select", options: PRIORITIES },
              { name: "issueDate", label: "Date of issue", type: "date", required: true },
              { name: "image", label: "Photo (optional)", type: "file", accept: "image/png,image/jpeg,image/webp", hint: "JPG, PNG or WEBP up to 5 MB" },
            ]}
            onSubmit={async (values) => {
              await API.post("/complaints/raise", toFormData(values));
              toast.success("Complaint submitted");
              reload();
            }}
          />
        </Card>
        <Card title="Your past complaints" actions={<Link to="/tenant-dashboard/complaint">View all</Link>}>
          {loading && !data ? <Skeleton /> : !data?.complaints.length ? <EmptyState title="No complaints raised yet" /> : (
            <ul className="list">
              {data.complaints.map((c) => (
                <li key={c._id}>
                  <div className="grow">
                    <Link to={`/tenant-dashboard/complaint/${c._id}`}><strong>{c.title}</strong></Link>
                    <br /><small className="muted">Flat {c.flatNumber} · {date(c.issueDate)}</small>
                  </div>
                  <Badge value={c.status} />
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
