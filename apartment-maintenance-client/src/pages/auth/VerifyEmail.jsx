import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import API, { errorMessage } from "../../api/axios";
import { Form } from "../../components/ui";
import AuthLayout from "./AuthLayout";

export default function VerifyEmail() {
  const [params] = useSearchParams();
  const token = params.get("token");
  const [state, setState] = useState({ status: "loading", message: "Verifying your email…" });
  const requested = useRef(false);

  useEffect(() => {
    // The token works once, so do not send it twice (React Strict Mode re-runs effects).
    if (requested.current) return;
    requested.current = true;
    if (!token) {
      setState({ status: "error", message: "This verification link is incomplete." });
      return;
    }
    API.get("/auth/verify-email", { params: { token } })
      .then(() => setState({ status: "ok", message: "Email verified. You can now sign in." }))
      .catch((err) => setState({ status: "error", message: errorMessage(err) }));
  }, [token]);

  const resend = async ({ email }) => {
    const res = await API.post("/auth/resend-verification", { email });
    setState({ status: "sent", message: res.data.message });
  };

  return (
    <AuthLayout title="Email verification">
      <p role="status" className={state.status === "error" ? "form-error" : ""}>{state.message}</p>
      {state.status === "error" && (
        <Form columns={1} submitLabel="Resend link" onSubmit={resend} fields={[{ name: "email", label: "Your email address", type: "email", required: true }]} />
      )}
      {state.status !== "loading" && <p><Link to="/login">Back to sign in</Link></p>}
    </AuthLayout>
  );
}
