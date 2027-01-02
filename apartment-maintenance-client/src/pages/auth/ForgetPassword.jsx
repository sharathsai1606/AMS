import { useState } from "react";
import { Link } from "react-router-dom";
import API from "../../api/axios";
import { Form } from "../../components/ui";
import AuthLayout from "./AuthLayout";

export default function ForgotPassword() {
  const [message, setMessage] = useState("");
  const submit = async ({ email }) => setMessage((await API.post("/auth/forgot-password", { email })).data.message);
  return (
    <AuthLayout title="Forgot password" subtitle="We will email you a link to choose a new one.">
      {message ? (
        <p role="status">{message}</p>
      ) : (
        <Form columns={1} submitLabel="Send reset link" onSubmit={submit} fields={[{ name: "email", label: "Email address", type: "email", required: true }]} />
      )}
      <p><Link to="/login">Back to sign in</Link></p>
    </AuthLayout>
  );
}
