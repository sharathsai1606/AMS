const nodemailer = require("nodemailer");

const transporter = nodemailer.createTransport({
  service: "Gmail", // or use SMTP details if not Gmail
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
  },
});

const sendVerificationEmail = async (email, token) => {
  const backendUrl = process.env.BACKEND_URL || "http://localhost:5500";
  const link = `${backendUrl}/api/auth/verify-email?token=${token}`;

  await transporter.sendMail({
    from: `"SV Prime" <${process.env.EMAIL_USER}>`,
    to: email,
    subject: "Verify Your Email - SV Prime",
    html: `<p>Click <a href="${link}">here</a> to verify your email.</p>`,
  });
};

module.exports = sendVerificationEmail;
