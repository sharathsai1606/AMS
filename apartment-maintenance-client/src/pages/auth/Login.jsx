import { useState } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import API, { errorMessage } from "../../api/axios";
import InstallApp from "../../components/InstallApp";
import { homeFor, useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import AuthLayout, { PasswordInput } from "./AuthLayout";

export default function Login() {
  const { user, features, login } = useAuth();
  const toast = useToast();
  const location = useLocation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [unverified, setUnverified] = useState(false);
  const [busy, setBusy] = useState(false);

  if (user) {
    const from = location.state?.from;
    return <Navigate to={from?.startsWith(homeFor(user)) ? from : homeFor(user)} replace />;
  }

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await login(email, password);
    } catch (err) {
      setError(errorMessage(err));
      setUnverified(err.response?.data?.code === "EMAIL_NOT_VERIFIED");
      setBusy(false);
    }
  };

  const resend = async () => {
    const res = await API.post("/auth/resend-verification", { email });
    toast.success(res.data.message);
  };

  return (
    <AuthLayout title="Sign in" subtitle="Welcome back. Enter your details to continue.">
      <form onSubmit={submit} className="form cols-1">
        <label className="field">
          <span>Email address</span>
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" required />
        </label>
        <PasswordInput id="password" label="Password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
        {error && (
          <p className="form-error" role="alert">
            {error} {unverified && <button type="button" className="link-btn" onClick={resend}>Resend verification email</button>}
          </p>
        )}
        <button type="submit" className="btn btn-primary btn-block" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
      </form>
      <p><Link to="/forgot-password">Forgot password?</Link></p>
      {features.publicSignup ? (
        <p className="muted">New resident? <Link to="/register">Create an account</Link></p>
      ) : (
        <p className="muted">Accounts are for apartment members. Ask the committee to add you.</p>
      )}
      <InstallApp />
    </AuthLayout>
  );
}
