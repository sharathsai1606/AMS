// server/routes/user.js

const express = require("express");
const userRoutes = express.Router();
const { getUserCount } = require("../controllers/userController");
const { getAllUsers } = require("../controllers/userController");
const { updateUser } = require("../controllers/userController");
const { deleteUser } = require("../controllers/userController");
const { addUser } = require("../controllers/userController");



// Route to get total user count

userRoutes.get("/count", getUserCount);
userRoutes.get("/getAll", getAllUsers);
userRoutes.put("/:id", updateUser);
userRoutes.delete("/:id", deleteUser);



module.exports = userRoutes;

