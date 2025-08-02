// routes/complaintRoutes.js
const express = require("express");
const router = express.Router();
const protect = require("../middleware/authMiddleware");
const upload = require("../middleware/uploadMiddleware");
const {
  raiseComplaint,
  getComplaints,
  getComplaintsForOwner,
  forwardToTenant,
  addCommentToComplaint,
  updateComplaintStatusByAdmin,
  forwardToAdmin,
  updateComplaintById,
  getForwardedComplaintsForAdmin,
} = require("../controllers/complaintController");

// router.put("/flat/:flatNo/forward", protect, forwardToAdmin);

router.put("/:id/forward", protect, forwardToAdmin);

router.get("/admin/forwarded", protect, getForwardedComplaintsForAdmin);

// Get complaints by role
router.get("/", protect, getComplaints);

// Get complaints for owner's flats
router.get("/owner-view", protect, getComplaintsForOwner);

// Forward complaint to tenant
router.post("/:id/forward", protect, forwardToTenant);

// Add comment to complaint
router.post("/:id/comment", protect, addCommentToComplaint);

// Update complaint by ID (tenant)
router.patch("/:id", protect, updateComplaintById);

router.put("/:id/status", protect, updateComplaintStatusByAdmin);

// Raise complaint
router.post("/raise", protect, upload.single("image"), raiseComplaint);

module.exports = router;
