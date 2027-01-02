// Creates the first administrator (public registration cannot).
// Usage: ADMIN_EMAIL=.. ADMIN_PASSWORD=.. [ADMIN_NAME=..] [ADMIN_PHONE=..] npm run create-admin
const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");
const env = require("../config/env");
const connectDB = require("../config/db");
const User = require("../models/User");

const run = async () => {
  env.assertRequired();
  const { ADMIN_EMAIL: email, ADMIN_PASSWORD: password, ADMIN_NAME = "Administrator", ADMIN_PHONE = "0000000000" } = process.env;
  if (!email || !password || password.length < 10) {
    throw new Error("Set ADMIN_EMAIL and ADMIN_PASSWORD (at least 10 characters)");
  }
  await connectDB(env.mongoUri);
  if (await User.exists({ email: email.toLowerCase() })) throw new Error("A user with that email already exists");
  await User.create({
    name: ADMIN_NAME,
    email: email.toLowerCase(),
    phone: ADMIN_PHONE,
    password: await bcrypt.hash(password, 12),
    role: "admin",
    isVerified: true,
  });
  console.log(`Administrator ${email} created`);
};

run()
  .catch((err) => {
    console.error(err.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
