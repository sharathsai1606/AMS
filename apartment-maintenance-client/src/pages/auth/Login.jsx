import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import API from "../../api/axios"; // Assuming axios.js is inside utils
import "./Login.css";

const Login = () => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();

    try {
      const res = await API.post("/auth/login", { email, password });

      const data = res.data;

      // Store user & token
      localStorage.setItem("user", JSON.stringify(data.user));
      localStorage.setItem("token", data.token);

      const role = data.user?.role;
      if (role === "admin") {
        navigate("/admin-dashboard");
      } else if (role === "owner") {
        navigate("/owner-dashboard");
      } else if (role === "tenant") {
        navigate("/tenant-dashboard");
      } else {
        alert("Invalid role. Cannot redirect.");
      }
    } catch (error) {
      console.error(error);
      alert(error.response?.data?.message || "Login failed");
    }
  };

  const handleForgotPassword = () => {
    navigate("/forgot-password");
  };

  return (
    <div className="auth-container">
      <h2>Login</h2>
      <form onSubmit={handleSubmit}>
        <input
          type="email"
          placeholder="Email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
        <br />
        <input
          type="password"
          placeholder="Password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
        <br />
        <button type="submit">Login</button>
      </form>
      <p
        onClick={handleForgotPassword}
        style={{
          marginTop: "10px",
          color: "blue",
          cursor: "pointer",
          textDecoration: "underline",
        }}
      >
        Forgot Password?
      </p>
    </div>
  );
};

export default Login;
