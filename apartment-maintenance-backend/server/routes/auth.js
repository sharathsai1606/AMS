const express = require("express");
const router = express.Router();
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const axios = require("axios");
const User = require("../models/User");
const crypto = require("crypto");
const sendVerificationEmail = require("../middleware/sendVerificationEmail");
const sendResetPasswordEmail = require("../middleware/sendResetPasswordEmail");

require("dotenv").config();

// 🔍 Check Email Availability and Validity
router.post("/check-email", async (req, res) => {
  try {
    const { email } = req.body;

    if (!email || typeof email !== "string") {
      return res.status(400).json({ message: "Email is required" });
    }

    // Step 1: Check if email already exists in DB
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(409).json({ message: "Email already exists" });
    }

    // Step 2: Validate email via Mailboxlayer
    const response = await axios.get("https://apilayer.net/api/check", {
      params: {
        access_key: process.env.MAILBOXLAYER_KEY,
        email: email,
        smtp: 1,
        format: 1,
      },
    });

    const data = response.data;

    // If Mailboxlayer returns error
    if (data.success === false) {
      return res.status(502).json({
        message: "Mailboxlayer error",
        error: data.error?.info || "Unknown error",
      });
    }

    // Step 3: Evaluate the response
    const { format_valid, mx_found, smtp_check, disposable, role, score } =
      data;

    if (!format_valid) {
      return res.status(422).json({ message: "Invalid email format" });
    }

    if (!mx_found) {
      return res
        .status(422)
        .json({ message: "Email domain has no MX records" });
    }

    if (disposable) {
      return res
        .status(422)
        .json({ message: "Disposable email addresses are not allowed" });
    }

    if (smtp_check === false) {
      return res.status(422).json({ message: "Email server did not respond" });
    }

    res.status(200).json({ message: "Email is available and valid" });
  } catch (err) {
    console.error("❌ Email check failed:", err.message);
    res
      .status(500)
      .json({ message: "Email validation failed", error: err.message });
  }
});

router.get("/verify-email", async (req, res) => {
  try {
    const { token } = req.query;

    const user = await User.findOne({ verificationToken: token });
    if (!user)
      return res.status(400).json({ message: "Invalid or expired token" });

    user.isVerified = true;
    user.verificationToken = null;
    await user.save();

    res.json({ message: "Email verified successfully" });
  } catch (err) {
    console.error("❌ Email verification error:", err);
    res.status(500).json({ message: "Email verification failed", error: err });
  }
});

// 🔐 Register
router.post("/register", async (req, res) => {
  try {
    const { name, flatNumber, email, phone, password, role } = req.body;

    const existingUser = await User.findOne({ email });
    if (existingUser)
      return res.status(400).json({ message: "Email already exists" });

    const hashedPassword = await bcrypt.hash(password, 10);

    // Generate email verification token
    const verificationToken = crypto.randomBytes(32).toString("hex");

    const newUser = new User({
      name,
      flatNumber,
      email,
      phone,
      password: hashedPassword,
      role,
      isVerified: false,
      verificationToken, // Store token for verification
    });

    const savedUser = await newUser.save();

    // Send email
    await sendVerificationEmail(email, verificationToken);

    res.status(201).json({
      message: "User registered successfully. Please verify your email.",
      userId: savedUser._id,
    });
  } catch (err) {
    console.error("❌ Registration error:", err);
    res.status(500).json({ message: "Registration failed", error: err });
  }
});

router.post("/login", async (req, res) => {
  try {
    const { email, password } = req.body;

    const user = await User.findOne({ email });
    if (!user) return res.status(400).json({ message: "User not found" });

    if (!user.isVerified) {
      return res.status(403).json({
        message:
          "Email not verified. Please verify your email before logging in.",
      });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch)
      return res.status(400).json({ message: "Invalid credentials" });

    const token = jwt.sign(
      {
        id: user._id,
        email: user.email,
        role: user.role,
        name: user.name,
      },
      process.env.JWT_SECRET,
      { expiresIn: "7d" }
    );

    res.json({
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        flatNumber: user.flatNumber,
        phone: user.phone,
      },
    });
  } catch (err) {
    console.error("❌ Login failed error:", err);
    res.status(500).json({ message: "Login failed", error: err });
  }
});

router.post("/forgot-password", async (req, res) => {
  try {
    const { email } = req.body;

    if (!email) return res.status(400).json({ message: "Email is required" });

    const user = await User.findOne({ email });
    if (!user) return res.status(404).json({ message: "User not found" });

    // Generate token & expiry (valid for 1 hour)
    const resetToken = crypto.randomBytes(32).toString("hex");
    user.resetPasswordToken = resetToken;
    user.resetPasswordExpires = Date.now() + 3600000; // 1 hour
    await user.save();

    // Send email
    await sendResetPasswordEmail(user.email, resetToken);

    res.json({ message: "Password reset link has been sent to your email" });
  } catch (err) {
    console.error("❌ Forgot password error:", err);
    res.status(500).json({ message: "Something went wrong", error: err });
  }
});

router.post("/reset-password/:token", async (req, res) => {
  try {
    const { password, confirmPassword } = req.body;
    const { token } = req.params;

    if (!password || !confirmPassword)
      return res
        .status(400)
        .json({ message: "Password and confirm password are required" });

    if (password !== confirmPassword)
      return res.status(400).json({ message: "Passwords do not match" });

    // Find user with matching token and check expiry
    const user = await User.findOne({
      resetPasswordToken: token,
      resetPasswordExpires: { $gt: Date.now() },
    });

    if (!user)
      return res.status(400).json({ message: "Invalid or expired token" });

    // Hash new password
    const hashedPassword = await bcrypt.hash(password, 10);
    user.password = hashedPassword;

    // Clear reset token and expiry
    user.resetPasswordToken = null;
    user.resetPasswordExpires = null;
    await user.save();

    res.json({ message: "Password has been reset successfully" });
  } catch (err) {
    console.error("❌ Reset password error:", err);
    res.status(500).json({ message: "Password reset failed", error: err });
  }
});

module.exports = router;
