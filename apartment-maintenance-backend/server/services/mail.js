const nodemailer = require("nodemailer");
const env = require("../config/env");

const outbox = []; // filled only during tests
let transporter;

const escapeHtml = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const send = async ({ to, subject, heading, body, link, linkLabel }) => {
  if (env.isTest) {
    outbox.push({ to, subject, link });
    return;
  }
  if (!env.email.user || !env.email.pass) {
    if (env.isProd) throw new Error("Email is not configured");
    // Development convenience only: lets you verify accounts without SMTP.
    console.log(`\n[mail not configured] ${subject} -> ${to}\n${link}\n`);
    return;
  }
  transporter ||= nodemailer.createTransport({ service: "Gmail", auth: env.email });
  await transporter.sendMail({
    from: `"SV Prime" <${env.email.user}>`,
    to,
    subject,
    html: `<h2>${escapeHtml(heading)}</h2><p>${escapeHtml(body)}</p><p><a href="${link}">${escapeHtml(linkLabel)}</a></p>`,
  });
};

const sendVerificationEmail = (user, token) =>
  send({
    to: user.email,
    subject: "Verify your email - SV Prime",
    heading: `Welcome, ${user.name}`,
    body: "Confirm your email address to activate your account. The link is valid for 24 hours.",
    link: `${env.frontendUrl}/verify-email?token=${token}`,
    linkLabel: "Verify my email",
  });

const sendResetPasswordEmail = (user, token, invite = false) =>
  send({
    to: user.email,
    subject: invite ? "Your SV Prime account is ready" : "Reset your password - SV Prime",
    heading: invite ? `Welcome, ${user.name}` : "Password reset",
    body: invite
      ? "An administrator created an account for you. Choose a password to start using it (valid for 72 hours)."
      : "Choose a new password. The link is valid for 1 hour. Ignore this email if you did not ask for it.",
    link: `${env.frontendUrl}/reset-password?token=${token}`,
    linkLabel: invite ? "Set my password" : "Reset my password",
  });

module.exports = { sendVerificationEmail, sendResetPasswordEmail, outbox };
