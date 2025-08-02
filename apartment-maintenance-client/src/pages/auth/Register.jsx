import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import API from "../../api/axios";
import "./Register.css";

const Register = () => {
  const [role, setRole] = useState("tenant");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [flatNumber, setFlatNumber] = useState("");
  const [phone, setPhone] = useState("");
  const [emailStatus, setEmailStatus] = useState(null);
  const [loading, setLoading] = useState(false);

  const navigate = useNavigate();

  // ✅ Check email availability & validity
  const handleEmailBlur = async () => {
    if (!email) return;
    try {
      setEmailStatus("Checking...");
      const res = await API.post("/auth/check-email", { email });
      setEmailStatus(res.data.message || "Email is valid and available");
    } catch (error) {
      setEmailStatus(error.response?.data?.message || "Invalid email");
    }
  };

  // ✅ Submit registration form
  const handleSubmit = async (e) => {
    e.preventDefault();

    try {
      setLoading(true);
      const res = await API.post("/auth/register", {
        name,
        email,
        password,
        role,
        flatNumber,
        phone,
      });

      alert(
        res.data.message ||
          "Registration successful! Please check your email to verify your account."
      );
      navigate("/login");
    } catch (error) {
      console.error(error);
      alert(error.response?.data?.message || "Registration failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-container">
      <h2>Register</h2>
      <form onSubmit={handleSubmit}>
        <input
          type="text"
          placeholder="Name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
        />
        <br />

        <input
          type="email"
          placeholder="Email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          onBlur={handleEmailBlur}
          required
        />
        {emailStatus && <p className="email-status">{emailStatus}</p>}
        <br />

        <input
          type="password"
          placeholder="Password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
        <br />

        <input
          type="text"
          placeholder="Flat Number"
          value={flatNumber}
          onChange={(e) => setFlatNumber(e.target.value)}
          required
        />
        <br />

        <input
          type="text"
          placeholder="Phone"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          required
        />
        <br />

        <input type="hidden" name="role" value={role} />

        <button type="submit" disabled={loading}>
          {loading ? "Registering..." : "Register"}
        </button>
      </form>
    </div>
  );
};

export default Register;
