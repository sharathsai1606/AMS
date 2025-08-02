import React, { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import API from "../../api/axios"; // same axios instance you use in Login
import "./Login.css"; // reuse the same minimal styles

const VerifyEmail = () => {
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token");

  const [status, setStatus] = useState("Verifying your email...");
  const [loading, setLoading] = useState(true);
  const [ok, setOk] = useState(false);
  const [email, setEmail] = useState(""); // for optional resend
  const [resending, setResending] = useState(false);

  const navigate = useNavigate();

  useEffect(() => {
    const verify = async () => {
      if (!token) {
        setStatus("Invalid verification link.");
        setLoading(false);
        return;
      }

      try {
        await API.get(`/auth/verify-email?token=${token}`);
        setOk(true);
        setStatus("✅ Email verified successfully! You can now log in.");
      } catch (err) {
        const msg =
          err.response?.data?.message || "Verification failed. Token may be expired.";
        setStatus(`❌ ${msg}`);
      } finally {
        setLoading(false);
      }
    };

    verify();
  }, [token]);

  const handleGoToLogin = () => {
    navigate("/login");
  };

  const resendVerification = async (e) => {
    e.preventDefault();
    if (!email) return;

    try {
      setResending(true);
      await API.post("/auth/resend-verification", { email });
      alert("Verification email resent. Please check your inbox.");
    } catch (err) {
      alert(err.response?.data?.message || "Failed to resend verification email.");
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="auth-container">
      <h2>Email Verification</h2>

      {loading ? (
        <p>{status}</p>
      ) : (
        <>
          <p>{status}</p>

          {ok ? (
          <button onClick={handleGoToLogin}>Go to Login</button>
          ) : (
            <>
              <hr style={{ margin: "16px 0" }} />
              <h4>Resend Verification Email</h4>
              <form onSubmit={resendVerification}>
                <input
                  type="email"
                  placeholder="Enter your email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
                <br />
                <button type="submit" disabled={resending}>
                  {resending ? "Sending..." : "Resend"}
                </button>
              </form>
            </>
          )}
        </>
      )}
    </div>
  );
};

export default VerifyEmail;
