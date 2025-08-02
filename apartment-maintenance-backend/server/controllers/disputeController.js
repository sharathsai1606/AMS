const Dispute = require("../models/Dispute");
const User = require("../models/User");

// Create a dispute
exports.createDispute = async (req, res) => {
  try {
    const { description, flatNumber, against, complaint } = req.body;
    const dispute = new Dispute({
      description,
      flatNumber,
      against,
      complaint: complaint || null,
      raisedBy: req.user.id,
    });
    await dispute.save();
    res.status(201).json({ message: "Dispute raised", dispute });
  } catch (error) {
    res.status(500).json({ message: "Error creating dispute", error });
  }
};

// Get disputes by logged-in user
exports.getDisputesByUser = async (req, res) => {
  try {
    const disputes = await Dispute.find({
      $or: [{ raisedBy: req.user.id }, { against: req.user.id }],
    })
      .populate("raisedBy", "name role")
      .populate("against", "name role")
      .populate("complaint", "title flatNumber")
      .sort({ createdAt: -1 });
    res.json(disputes);
  } catch (error) {
    res.status(500).json({ message: "Error fetching disputes", error });
  }
};

// Admin: Get all disputes
exports.getAllDisputes = async (req, res) => {
  try {
    if (req.user.role !== "admin") {
      return res.status(403).json({ message: "Access denied" });
    }
    const disputes = await Dispute.find()
      .populate("raisedBy", "name role")
      .populate("against", "name role")
      .populate("complaint", "title flatNumber")
      .sort({ createdAt: -1 });
    res.json(disputes);
  } catch (error) {
    res.status(500).json({ message: "Error fetching all disputes", error });
  }
};

// Add comment to a dispute
exports.addCommentToDispute = async (req, res) => {
  try {
    const { text } = req.body;
    const dispute = await Dispute.findById(req.params.id);
    if (!dispute) {
      return res.status(404).json({ message: "Dispute not found" });
    }
    const comment = {
      text,
      author: req.user.id,
      role: req.user.role,
    };
    dispute.comments.push(comment);
    await dispute.save();
    res.json({ message: "Comment added", comments: dispute.comments });
  } catch (error) {
    res.status(500).json({ message: "Error adding comment", error });
  }
};

// Update dispute status
exports.updateDisputeStatus = async (req, res) => {
  try {
    const { status } = req.body;
    const allowedStatuses = ["Open", "In Review", "Resolved", "Rejected"];
    if (!allowedStatuses.includes(status)) {
      return res.status(400).json({ message: "Invalid status" });
    }
    const dispute = await Dispute.findById(req.params.id);
    if (!dispute) {
      return res.status(404).json({ message: "Dispute not found" });
    }

    if (
      req.user.role !== "admin" &&
      req.user.id !== dispute.against.toString()
    ) {
      return res.status(403).json({ message: "Permission denied" });
    }

    dispute.status = status;
    await dispute.save();
    res.json({ message: "Status updated", dispute });
  } catch (error) {
    res.status(500).json({ message: "Error updating status", error });
  }
};
