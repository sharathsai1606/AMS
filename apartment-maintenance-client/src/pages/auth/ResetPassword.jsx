import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import API, { errorMessage } from "../../api/axios";
import AuthLayout, { PasswordInput } from "./AuthLayout";

export default function ResetPassword() {
  const [params] = useSearchParams();
  const token = params.get("token");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    if (password !== confirmPassword) return setError("Passwords do not match");
    setBusy(true);
    try {
      const res = await API.post(`/auth/reset-password/${encodeURIComponent(token)}`, { password, confirmPassword });
      setDone(res.data.message);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
    return undefined;
  };

  return (
    <AuthLayout title="Choose a new password">
      {!token ? (
        <p className="form-error" role="alert">This reset link is incomplete. <Link to="/forgot-password">Request a new one</Link>.</p>
      ) : done ? (
        <p role="status">{done}</p>
      ) : (
        <form onSubmit={submit} className="form cols-1">
          <PasswordInput id="password" label="New password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" minLength={8} />
          <PasswordInput id="confirm" label="Confirm password" value={confirmPassword} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" minLength={8} />
          {error && <p className="form-error" role="alert">{error}</p>}
          <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? "Saving…" : "Reset password"}</button>
        </form>
      )}
      <p><Link to="/login">Back to sign in</Link></p>
    </AuthLayout>
  );
}
