const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const dotenv = require("dotenv");
const connectDB = require("./config/db");
const maintenanceScheduleRoutes = require("./routes/maintenanceSchedule");
const maintenanceRecordRoutes = require("./routes/maintenanceRecord");

dotenv.config();
connectDB();

const app = express();

app.use(
  cors({
    origin: "http://localhost:5173",
    credentials: true,
  })
);

app.use(express.json());

// ✅ All Routes - Place BEFORE app.listen()
const complaintRoutes = require("./routes/complaints");
const authRoutes = require("./routes/auth");
const maintenanceRoutes = require("./routes/maintenance");
const disputeRoutes = require("./routes/disputes");
const userRoutes = require("./routes/users");
const ownerRoutes = require("./routes/owner");
const tenantRoutes = require("./routes/tenantRoutes");
const paypalRoutes = require("./routes/paypal");

app.use("/api/complaints", complaintRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/maintenance", maintenanceRoutes);
app.use("/api/disputes", disputeRoutes);
app.use("/uploads", express.static("uploads"));
app.use("/api/users", userRoutes);
app.use("/api/owner", ownerRoutes);
app.use("/api/tenants", tenantRoutes);
app.use("/api/paypal", paypalRoutes);
app.use("/api/maintenance-schedules", maintenanceScheduleRoutes); // ✅ Moved up
app.use("/api/maintenance-records", maintenanceRecordRoutes); // ✅ Moved up

// ✅ Now listen at the very end
const PORT = process.env.PORT || 5500;
app.listen(PORT, "0.0.0.0", () =>
  console.log(`Server running on port ${PORT}`)
);
