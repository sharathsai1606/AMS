import { useState } from "react";
import { Link, Navigate } from "react-router-dom";
import API, { errorMessage } from "../../api/axios";
import { homeFor, useAuth } from "../../context/AuthContext";
import AuthLayout, { PasswordInput } from "./AuthLayout";

const empty = { name: "", email: "", phone: "", flatNumber: "", role: "tenant", password: "", confirmPassword: "" };

export default function Register() {
  const { user, ready, features } = useAuth();
  const [form, setForm] = useState(empty);
  const [emailStatus, setEmailStatus] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to={homeFor(user)} replace />;
  if (ready && !features.publicSignup) return <Navigate to="/login" replace />;

  const bind = (name) => ({ id: name, name, value: form[name], onChange: (e) => setForm({ ...form, [name]: e.target.value }), required: true });

  const checkEmail = async () => {
    setEmailStatus("");
    if (!form.email.includes("@")) return;
    try {
      const res = await API.post("/auth/check-email", { email: form.email });
      setEmailStatus(res.data.message);
    } catch (err) {
      setEmailStatus(errorMessage(err));
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    if (form.password !== form.confirmPassword) return setError("Passwords do not match");
    setBusy(true);
    try {
      const res = await API.post("/auth/register", form);
      setDone(res.data.message);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
    return undefined;
  };

  if (done) {
    return (
      <AuthLayout title="Check your inbox">
        <p role="status">{done}</p>
        <Link to="/login" className="btn btn-primary">Go to sign in</Link>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="Create an account" subtitle="For flat owners and tenants. The office links your flat after verification.">
      <form onSubmit={submit} className="form">
        <label className="field span-all"><span>Full name</span><input {...bind("name")} autoComplete="name" /></label>
        <label className="field span-all">
          <span>Email address</span>
          <input {...bind("email")} type="email" autoComplete="email" onBlur={checkEmail} />
          {emailStatus && <small className="muted" role="status">{emailStatus}</small>}
        </label>
        <label className="field"><span>Phone number</span><input {...bind("phone")} type="tel" autoComplete="tel" /></label>
        <label className="field"><span>Flat number</span><input {...bind("flatNumber")} placeholder="A-101" /></label>
        <label className="field span-all">
          <span>I am a</span>
          <select {...bind("role")}>
            <option value="tenant">Tenant</option>
            <option value="owner">Flat owner</option>
          </select>
        </label>
        <PasswordInput {...bind("password")} label="Password" autoComplete="new-password" minLength={8} />
        <PasswordInput {...bind("confirmPassword")} label="Confirm password" autoComplete="new-password" minLength={8} />
        <small className="muted span-all">At least 8 characters, with a letter and a number.</small>
        {error && <p className="form-error span-all" role="alert">{error}</p>}
        <button type="submit" className="btn btn-primary span-all" disabled={busy}>{busy ? "Creating account…" : "Create account"}</button>
      </form>
      <p className="muted">Already registered? <Link to="/login">Sign in</Link></p>
    </AuthLayout>
  );
}
