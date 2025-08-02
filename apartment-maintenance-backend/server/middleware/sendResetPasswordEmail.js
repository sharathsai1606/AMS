const nodemailer = require("nodemailer");

const transporter = nodemailer.createTransport({
  service: "Gmail",
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
  },
});

const sendResetPasswordEmail = async (email, token) => {
  const link = `${process.env.FRONTEND_URL}/reset-password?token=${token}`;
  await transporter.sendMail({
    from: `"SV Prime" <${process.env.EMAIL_USER}>`,
    to: email,
    subject: "Reset Your Password - SV Prime",
    html: `<p>Click <a href="${link}">here</a> to reset your password. The link is valid for 1 hour.</p>`,
  });
};

module.exports = sendResetPasswordEmail;
