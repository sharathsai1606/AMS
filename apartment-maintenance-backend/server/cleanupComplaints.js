// scripts/cleanupComplaints.js
const mongoose = require("mongoose");
require("dotenv").config();

const Complaint = require("./models/Complaint");

const start = async () => {
  try {
    await mongoose.connect(process.env.MONGO_URI, {
      useNewUrlParser: true,
      useUnifiedTopology: true,
    });
    console.log("✅ MongoDB Connected");

    // ✅ Uncomment one of the actions below:

    // 🔥 1. Delete all complaints
    await Complaint.deleteMany({});
    console.log("🗑️ All complaints deleted.");

    // 🔍 2. OR drop the collection entirely
    // await mongoose.connection.collection("complaints").drop();
    // console.log("🔥 Complaints collection dropped.");

    // 🧪 3. OR log one document
    // const one = await Complaint.findOne();
    // console.log("Sample Complaint:", one);

    await mongoose.disconnect();
    console.log("🔌 Disconnected from MongoDB");
  } catch (error) {
    console.error("❌ Error:", error.message);
    process.exit(1);
  }
};

start();
