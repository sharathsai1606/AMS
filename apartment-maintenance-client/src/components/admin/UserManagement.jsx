import React, { useState, useEffect } from "react";
import API from "../../api/axios";
import "./UserManagement.css";

const UserManagement = () => {
  const [users, setUsers] = useState([]);
  const [editingUser, setEditingUser] = useState(null);
  const [formData, setFormData] = useState({ name: "", email: "", phone: "", role: "", flatNumber: "" });

  const [showAddModal, setShowAddModal] = useState(false);
  const [newUser, setNewUser] = useState({
    name: "",
    email: "",
    phone: "",
    role: "owner",
    flatNumber: "",
    password: "default123" 
  });

  useEffect(() => {
    const fetchUsers = async () => {
      try {
        const res = await API.get("/users/getAll");
        setUsers(res.data);
      } catch (err) {
        console.error("Error fetching users", err);
      }
    };
    fetchUsers();
  }, []);

  const handleEdit = (user) => {
    setEditingUser(user);
    setFormData({
      name: user.name || "",
      email: user.email || "",
      phone: user.phone || "",
      role: user.role || "",
      flatNumber: user.flatNumber || "",
    });
  };

  const handleUpdate = async () => {
    try {
      await API.put(`/users/${editingUser._id}`, formData);
      setUsers((prev) =>
        prev.map((user) =>
          user._id === editingUser._id ? { ...user, ...formData } : user
        )
      );
      setEditingUser(null);
    } catch (err) {
      console.error("Failed to update user", err);
    }
  };

  const handleDelete = async (id) => {
    if (window.confirm("Are you sure you want to delete this user?")) {
      try {
        await API.delete(`/users/${id}`);
        setUsers(users.filter((user) => user._id !== id));
      } catch (error) {
        console.error("Failed to delete user", error);
      }
    }
  };

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleAddUserClick = () => setShowAddModal(true);

  const handleAddModalClose = () => {
    setNewUser({ name: "", email: "", phone: "", role: "", flatNumber: "", password: "default123" });
    setShowAddModal(false);
  };

  const handleNewUserChange = (e) => {
    setNewUser({ ...newUser, [e.target.name]: e.target.value });
  };

  const handleAddUserSubmit = async () => {
    try {
      const cleanedFlatNumber = newUser.flatNumber
        .split(",")
        .map(f => f.trim())
        .filter(f => f)
        .join(",");

      const payload = { ...newUser, flatNumber: cleanedFlatNumber };

      await API.post("/auth/register", payload);

      const res = await API.get("/users/getAll");
      setUsers(res.data);

      handleAddModalClose();
    } catch (error) {
      console.error("Failed to add user", error);
      alert(error.response?.data?.message || "Add user failed");
    }
  };


  return (
    <div className="user-container">
      <div className="user-header">
        <h2>User Management</h2>
        <button onClick={handleAddUserClick} className="add-button">+ Add User</button>
      </div>

      <table className="user-table">
        <thead>
          <tr>
            <th>ID</th>
            <th>Name</th>
            <th>Email</th>
            <th>Flat Number</th>
            <th>Role</th>
            <th>Phone Number</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          {users.length === 0 ? (
            <tr><td colSpan="7">No users found</td></tr>
          ) : (
            users.map((user, index) => (
              <tr key={user._id}>
                <td>{index + 1}</td>
                <td>{user.name}</td>
                <td>{user.email}</td>
                <td>{user.flatNumber}</td>
                <td>{user.role}</td>
                <td>{user.phone}</td>
                <td>
                  <button onClick={() => handleEdit(user)} className="action-button">Edit</button>
                  <button onClick={() => handleDelete(user._id)} className="action-button delete">Delete</button>
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>

      {/* Edit Modal */}
      {editingUser && (
        <div className="modal">
          <div className="modal-content">
            <h3>Edit User</h3>
            <label>Name:
              <input type="text" name="name" value={formData.name} onChange={handleChange} />
            </label>
            <label>Email:
              <input type="text" name="email" value={formData.email} onChange={handleChange} />
            </label>
            <label>Phone:
              <input type="text" name="phone" value={formData.phone} onChange={handleChange} />
            </label>
            <label>Role:
              <select name="role" value={formData.role} onChange={handleChange}>
                <option value="tenant">Tenant</option>
                <option value="owner">Owner</option>
                <option value="admin">Admin</option>
              </select>
            </label>
            <label>Flat Number:
              <input type="text" name="flatNumber" value={formData.flatNumber} onChange={handleChange} />
            </label>
            <div className="modal-actions">
              <button onClick={handleUpdate} className="action-button">Update</button>
              <button onClick={() => setEditingUser(null)} className="action-button delete">Cancel</button>
            </div>
          </div>
        </div>
      )}

      
      {showAddModal && (
        <div className="modal">
          <div className="modal-content">
            <h3>Add Owner</h3>
            <label>Name:
              <input type="text" name="name" value={newUser.name} onChange={handleNewUserChange} />
            </label>
            <label>Email:
              <input type="email" name="email" value={newUser.email} onChange={handleNewUserChange} />
            </label>
            <label>Phone:
              <input type="text" name="phone" value={newUser.phone} onChange={handleNewUserChange} />
            </label>
            <label>Role:
              <select name="role" value={newUser.role} onChange={handleNewUserChange}>
                <option value="tenant">Tenant</option>
                <option value="owner">Owner</option>
              </select>
            </label>
            <label>Flat Numbers (comma-separated):
              <input type="text" name="flatNumber" value={newUser.flatNumber} onChange={handleNewUserChange} placeholder="A101, A102, A103" />
            </label>
            <div className="modal-actions">
              <button onClick={handleAddUserSubmit} className="action-button">Add</button>
              <button onClick={handleAddModalClose} className="action-button delete">Cancel</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default UserManagement;
