const { ZodError } = require("zod");
const multer = require("multer");
const { HttpError } = require("../utils/http");
const env = require("../config/env");

const notFoundHandler = (req, res) => res.status(404).json({ message: "Route not found" });

// eslint-disable-next-line no-unused-vars
const errorHandler = (err, req, res, next) => {
  if (err instanceof ZodError) {
    const errors = err.issues.map((i) => ({ field: i.path.join("."), message: i.message }));
    return res.status(400).json({ message: errors[0]?.message || "Invalid request", errors });
  }
  if (err instanceof HttpError) {
    return res.status(err.status).json({ message: err.message, code: err.code });
  }
  if (err instanceof multer.MulterError) {
    const message = err.code === "LIMIT_FILE_SIZE" ? "File is too large" : "Upload rejected";
    return res.status(400).json({ message });
  }
  if (err.code === 11000) return res.status(409).json({ message: "That record already exists" });
  if (err.name === "ValidationError" || err.name === "CastError") {
    return res.status(400).json({ message: "Invalid data submitted" });
  }
  if (err.type === "entity.parse.failed") return res.status(400).json({ message: "Malformed JSON" });
  if (err.type === "entity.too.large") return res.status(413).json({ message: "Request is too large" });

  if (!env.isTest) console.error(err);
  res.status(500).json({ message: "Something went wrong on our side" });
};

module.exports = { errorHandler, notFoundHandler };
