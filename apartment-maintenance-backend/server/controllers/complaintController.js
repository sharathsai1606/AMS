const Complaint = require("../models/Complaint");

// @desc    Raise a complaint
// @route   POST /api/complaints/raise
// @access  Private (Tenant)
const raiseComplaint = async (req, res) => {
  try {
    const { title, description, priority, issueDate } = req.body;

    const complaint = new Complaint({
      title,
      description,
      priority,
      status: "Pending",
      raisedBy: req.user._id,
      flatNumber: req.user.flatNumber,
      forwardedToAdmin: false,
      issueDate,
    });

    await complaint.save();

    res.status(201).json({
      message: "Complaint raised successfully",
      complaint,
    });
  } catch (error) {
    res.status(500).json({
      message: "Failed to raise complaint",
      error: error.message,
    });
  }
};

// @desc    Get complaints based on user role and filters
// @route   GET /api/complaints
// @access  Private
const getComplaints = async (req, res) => {
  try {
    if (!req.user) {
      return res.status(401).json({ message: "Unauthorized user" });
    }

    const { status, flatNumber, priority } = req.query;
    let filter = {};

    if (req.user.role === "admin") {
      if (status) filter.status = status;
      if (flatNumber) filter.flatNumber = flatNumber;
      if (priority) filter.priority = priority;
    } else if (req.user.role === "owner") {
      filter.flatNumber = req.user.flatNumber;
    } else {
      filter.raisedBy = req.user._id;
    }

    const complaints = await Complaint.find(filter).populate(
      "raisedBy",
      "name email flatNumber"
    );

    res.status(200).json({ complaints });
  } catch (error) {
    console.error("Error in getComplaints:", error);
    res
      .status(500)
      .json({ message: "Failed to fetch complaints", error: error.message });
  }
};

// @desc    Get all complaints related to the owner's flats
// @route   GET /api/complaints/owner-view
// @access  Private (Owner)
const getComplaintsForOwner = async (req, res) => {
  try {
    if (req.user.role !== "owner") {
      return res.status(403).json({ message: "Access denied. Owner only." });
    }

    const complaints = await Complaint.find({ flatNumber: req.user.flatNumber })
      .populate("raisedBy", "name email")
      .sort({ createdAt: -1 });

    res.status(200).json({ complaints });
  } catch (error) {
    res.status(500).json({
      message: "Failed to fetch complaints for owner",
      error: error.message,
    });
  }
};

// @desc    Owner forwards a complaint to tenant with comment
// @route   POST /api/complaints/:id/forward
// @access  Private (Owner)
const forwardToTenant = async (req, res) => {
  try {
    const complaint = await Complaint.findById(req.params.id);

    if (!complaint) {
      return res.status(404).json({ message: "Complaint not found" });
    }

    if (req.user.role !== "owner") {
      return res
        .status(403)
        .json({ message: "Only owners can forward complaints" });
    }

    const comment = {
      text: req.body.text,
      author: req.user._id,
      role: "owner",
      createdAt: new Date(),
    };

    complaint.comments.push(comment);
    await complaint.save();

    res.status(200).json({
      message: "Complaint forwarded to tenant",
      comments: complaint.comments,
    });
  } catch (error) {
    res
      .status(500)
      .json({ message: "Failed to forward complaint", error: error.message });
  }
};

// @desc    Add a comment to a complaint
// @route   POST /api/complaints/:id/comment
// @access  Private (Tenant/Owner)
const addCommentToComplaint = async (req, res) => {
  try {
    const { text } = req.body;
    const complaint = await Complaint.findById(req.params.id);

    if (!complaint) {
      return res.status(404).json({ message: "Complaint not found" });
    }

    const comment = {
      text,
      author: req.user._id,
      role: req.user.role,
      createdAt: new Date(),
    };

    complaint.comments.push(comment);
    await complaint.save();

    res.status(200).json({
      message: "Comment added",
      comments: complaint.comments,
    });
  } catch (error) {
    res
      .status(500)
      .json({ message: "Failed to add comment", error: error.message });
  }
};

// @desc    Owner forwards complaint to Admin using flat number
// @route   PUT /api/complaints/flat/:flat/forward
// @access  Private (Owner)
const forwardToAdmin = async (req, res) => {
  try {
    // const complaint = await Complaint.findOne({
    //   flatNumber: req.params.flatNo,
    // });
    const complaint = await Complaint.findById(req.params.id);

    if (!complaint) {
      return res
        .status(404)
        .json({ message: "Complaint not found for this flat number" });
    }

    if (req.user.role !== "owner") {
      return res
        .status(403)
        .json({ message: "Only owners can forward to admin" });
    }

    const comment = {
      text: req.body.forwardComment || "Forwarded to admin for escalation.",
      author: req.user._id,
      role: "owner",
      createdAt: new Date(),
    };

    complaint.comments.push(comment);
    complaint.forwardedToAdmin = true;
    complaint.status = "Escalated to Admin";

    await complaint.save();

    res
      .status(200)
      .json({ message: "Complaint forwarded to admin", complaint });
  } catch (error) {
    res
      .status(500)
      .json({ message: "Failed to forward complaint", error: error.message });
  }
};

// @desc    Get complaints forwarded to admin
// @route   GET /api/complaints/admin/forwarded
// @access  Private (Admin)
const getForwardedComplaintsForAdmin = async (req, res) => {
  try {
    if (req.user.role !== "admin") {
      return res
        .status(403)
        .json({ message: "Only admins can view forwarded complaints" });
    }

    const complaints = await Complaint.find({ forwardedToAdmin: true }).sort({
      createdAt: -1,
    });

    res.status(200).json({ complaints });
  } catch (error) {
    res.status(500).json({
      message: "Failed to fetch forwarded complaints",
      error: error.message,
    });
  }
};

// @desc    Update complaint fields (title, description, priority) by tenant
// @route   PATCH /api/complaints/:id
// @access  Private (Tenant)
const updateComplaintById = async (req, res) => {
  try {
    const complaint = await Complaint.findById(req.params.id);

    if (!complaint) {
      return res.status(404).json({ message: "Complaint not found" });
    }

    // Only the tenant who raised it can edit (and only if not resolved)
    if (String(complaint.raisedBy) !== String(req.user._id)) {
      return res.status(403).json({ message: "Not authorized" });
    }
    if (complaint.status === "Resolved") {
      return res
        .status(400)
        .json({ message: "Cannot edit resolved complaint" });
    }

    // Update editable fields
    complaint.title = req.body.title || complaint.title;
    complaint.description = req.body.description || complaint.description;
    complaint.priority = req.body.priority || complaint.priority;

    await complaint.save();
    res.status(200).json({ message: "Complaint updated", complaint });
  } catch (error) {
    console.error(error);
    res
      .status(500)
      .json({ message: "Failed to update complaint", error: error.message });
  }
};

// @desc    Admin updates complaint status
// @route   PUT /api/complaints/:id/status
// @access  Private (Admin)
const updateComplaintStatusByAdmin = async (req, res) => {
  try {
    const { status, comment } = req.body;

    const complaint = await Complaint.findById(req.params.id);

    if (!complaint) {
      return res.status(404).json({ message: "Complaint not found" });
    }

    // Only admin can perform this
    if (req.user.role !== "admin") {
      return res.status(403).json({ message: "Unauthorized action" });
    }

    complaint.status = status;

    if (comment) {
      complaint.comments.push({
        text: comment,
        author: req.user._id,
        role: "admin",
        createdAt: new Date(),
      });
    }

    await complaint.save();

    res.status(200).json({
      message: "Complaint status updated successfully",
      complaint,
    });
  } catch (error) {
    console.error("Status Update Error:", error);
    res.status(500).json({ message: "Internal Server Error" });
  }
};

module.exports = {
  raiseComplaint,
  getComplaints,
  getComplaintsForOwner,
  forwardToTenant,
  addCommentToComplaint,
  forwardToAdmin,
  getForwardedComplaintsForAdmin,
  updateComplaintStatusByAdmin,
  updateComplaintById,
};
