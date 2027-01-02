const env = require("./config/env");
const connectDB = require("./config/db");
const createApp = require("./app");
const { runReminders } = require("./services/reminders");

const start = async () => {
  env.assertRequired();
  await connectDB(env.mongoUri);
  console.log("MongoDB connected");

  createApp({ authLimit: Number(process.env.AUTH_RATE_LIMIT) || 30 }).listen(env.port, "0.0.0.0", () =>
    console.log(`API listening on port ${env.port}`)
  );

  const remind = () => runReminders().catch((err) => console.error("Reminder job failed:", err.message));
  remind();
  setInterval(remind, 60 * 60 * 1000).unref();
};

start().catch((err) => {
  console.error("Startup failed:", err.message);
  process.exit(1);
});
