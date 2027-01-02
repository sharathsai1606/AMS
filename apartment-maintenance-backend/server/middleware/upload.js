const multer = require("multer");
const env = require("../config/env");
const { badRequest } = require("../utils/http");
const { detectType } = require("../services/files");

const parser = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.maxUploadBytes, files: 5, fields: 30 },
});

/** Checks file contents (not just the declared type) before anything is written. */
const checkContents = (allowPdf) => (req, res, next) => {
  const files = req.file ? [req.file] : Object.values(req.files || {}).flat();
  for (const file of files) {
    const type = detectType(file.buffer);
    if (!type || (!allowPdf && type.mime === "application/pdf")) {
      throw badRequest(allowPdf ? "Only JPG, PNG, WEBP or PDF files are allowed" : "Only JPG, PNG or WEBP images are allowed");
    }
    file.detected = type;
  }
  next();
};

const images = (fields) => [parser.fields(fields), checkContents(false)];
const single = (name) => [parser.single(name), checkContents(true)];

module.exports = { images, single };
