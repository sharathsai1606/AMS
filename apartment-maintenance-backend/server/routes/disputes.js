const express = require("express");
const router = express.Router();
const Dispute = require("../models/Dispute");
const protect = require("../middleware/authMiddleware");

// Create Dispute
router.post("/", protect, async (req, res) => {
  try {
    const dispute = new Dispute({
      raisedBy: req.user._id,
      flatNumber: req.user.flatNumber,
      ...req.body,
    });
    await dispute.save();
    res.status(201).json({ message: "Dispute raised successfully", dispute });
  } catch (err) {
    res.status(500).json({ error: "Failed to raise dispute" });
  }
});

// Get All Disputes (Admin)
router.get("/", protect, async (req, res) => {
  try {
    const disputes = await Dispute.find()
      .populate("raisedBy", "name role")
      .populate("against", "name role") // ✅ ADDED HERE
      .populate("complaint", "title flatNumber")
      .sort({ createdAt: -1 });
    res.json({ disputes });
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch disputes" });
  }
});

// Get My Disputes
router.get("/my", protect, async (req, res) => {
  try {
    const disputes = await Dispute.find({ raisedBy: req.user._id })
      .populate("against", "name flatNumber")  
      .populate("complaint", "title flatNumber"); 
    res.json({ disputes });
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch your disputes" });
  }
});

// Update Dispute Status
router.patch("/:id/status", protect, async (req, res) => {
  try {
    const { status } = req.body;
    const updated = await Dispute.findByIdAndUpdate(
      req.params.id,
      { status },
      { new: true }
    );
    res.json({ message: "Status updated", updated });
  } catch (err) {
    res.status(500).json({ error: "Failed to update status" });
  }
});

// Add Comment to Dispute
router.post("/:id/comments", protect, async (req, res) => {
  try {
    const { text } = req.body;
    const dispute = await Dispute.findById(req.params.id);
    dispute.comments.push({
      text,
      author: req.user._id,
      role: req.user.role,
    });
    await dispute.save();
    res.json({ message: "Comment added", dispute });
  } catch (err) {
    res.status(500).json({ error: "Failed to add comment" });
  }
});

module.exports = router;
