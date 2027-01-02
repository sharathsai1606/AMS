// Loads fictional demo data into an EMPTY development database.
const crypto = require("crypto");
const mongoose = require("mongoose");
const env = require("../config/env");
const connectDB = require("../config/db");

const run = async () => {
  env.assertRequired();
  if (env.isProd) throw new Error("Seeding is disabled in production");
  await connectDB(env.mongoUri);

  for (const { name } of await mongoose.connection.db.listCollections().toArray()) {
    if (await mongoose.connection.db.collection(name).countDocuments()) {
      throw new Error(`Database "${mongoose.connection.name}" already has data (${name}). Nothing was changed.`);
    }
  }
  const password = process.env.SEED_PASSWORD || `Demo-${crypto.randomBytes(5).toString("hex")}1`;
  await require("./seedData")(password);
  console.log(`Demo data loaded into "${mongoose.connection.name}".`);
  console.log("Sign in as admin@, owner@, tenant@ or staff@example.com");
  console.log(`Password for all demo accounts: ${password}`);
};

run()
  .catch((err) => {
    console.error(err.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
