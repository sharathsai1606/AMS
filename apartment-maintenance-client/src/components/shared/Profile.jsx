import API from "../../api/axios";
import InstallApp from "../InstallApp";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { Badge, Card, Form, PageHeader } from "../ui";
import { date, titleCase } from "../../utils/format";

export default function Profile() {
  const { user, setUser } = useAuth();
  const toast = useToast();

  return (
    <>
      <PageHeader title="Profile" subtitle="Your account details and password" />
      <Card>
        <dl className="details">
          <div><dt>Email</dt><dd>{user.email}</dd></div>
          <div><dt>Role</dt><dd>{titleCase(user.role)}</dd></div>
          <div><dt>Flat</dt><dd>{user.flatNumber || "—"}</dd></div>
          <div><dt>Status</dt><dd><Badge value={user.isVerified ? "Verified" : "Unverified"} /></dd></div>
          <div><dt>Member since</dt><dd>{date(user.createdAt)}</dd></div>
        </dl>
      </Card>
      <InstallApp />
      <div className="grid">
        <Card title="Edit details">
          <Form
            columns={1}
            values={user}
            fields={[
              { name: "name", label: "Full name", required: true },
              { name: "phone", label: "Phone number", type: "tel", required: true },
            ]}
            onSubmit={async ({ name, phone }) => {
              const res = await API.patch("/auth/me", { name, phone });
              setUser(res.data.user);
              toast.success("Profile updated");
            }}
          />
        </Card>
        <Card title="Change password">
          <Form
            columns={1}
            resetOnSuccess
            submitLabel="Change password"
            fields={[
              { name: "currentPassword", label: "Current password", type: "password", required: true },
              { name: "newPassword", label: "New password", type: "password", required: true, hint: "At least 8 characters, with a letter and a number" },
              { name: "confirm", label: "Confirm new password", type: "password", required: true },
            ]}
            onSubmit={async ({ currentPassword, newPassword, confirm }) => {
              if (newPassword !== confirm) throw { response: { data: { message: "Passwords do not match" } } };
              await API.post("/auth/change-password", { currentPassword, newPassword });
              toast.success("Password changed");
            }}
          />
        </Card>
      </div>
    </>
  );
}
