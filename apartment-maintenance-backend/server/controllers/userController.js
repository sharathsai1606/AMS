const User = require("../models/User.js");

// Total users count
const getUserCount = async (req, res) => {
  try {
    const total = await User.countDocuments();
    const tenants = await User.countDocuments({ role: "tenant" });
    const owners = await User.countDocuments({ role: "owner" });

    res.status(200).json({
      totalUsers: total,
      totalTenants: tenants,
      totalOwners: owners,
    });
  } catch (error) {
    res.status(500).json({ error: "Failed to fetch user counts" });
  }
};

// Get all users
const getAllUsers = async (req, res) => {
  try {
    const users = await User.find({}, "_id name role email phone flatNumber");
    res.status(200).json(users);
  } catch (error) {
    res.status(500).json({ error: "Failed to fetch users" });
  }
};

// Update a user
const updateUser = async (req, res) => {
  try {
    const { id } = req.params;
    const { name, flatNumber, email, phone, role } = req.body;
    const updated = await User.findByIdAndUpdate(
      id,
      { name, flatNumber, email, phone, role },
      { new: true }
    );
    res.status(200).json(updated);
  } catch (err) {
    res.status(500).json({ error: "Failed to update user" });
  }
};

// Delete a user
const deleteUser = async (req, res) => {
  try {
    await User.findByIdAndDelete(req.params.id);
    res.status(200).json({ message: "User deleted" });
  } catch (err) {
    res.status(500).json({ error: "Failed to delete user" });
  }
};

// Export all functions
module.exports = {
  getUserCount,
  getAllUsers,
  updateUser,
  deleteUser,
};
