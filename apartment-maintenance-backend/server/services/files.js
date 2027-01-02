const crypto = require("crypto");
const fs = require("fs/promises");
const path = require("path");
const env = require("../config/env");
const Doc = require("../models/Document");

const startsWith = (buf, bytes, offset = 0) => bytes.every((b, i) => buf[offset + i] === b);

const detectType = (buf) => {
  if (!buf || buf.length < 12) return null;
  if (startsWith(buf, [0xff, 0xd8, 0xff])) return { mime: "image/jpeg", ext: ".jpg" };
  if (startsWith(buf, [0x89, 0x50, 0x4e, 0x47])) return { mime: "image/png", ext: ".png" };
  if (buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP") {
    return { mime: "image/webp", ext: ".webp" };
  }
  if (buf.toString("ascii", 0, 5) === "%PDF-") return { mime: "application/pdf", ext: ".pdf" };
  return null;
};

const pathFor = (storedName) => path.join(env.uploadDir, path.basename(storedName));

/** Writes an already-validated upload to the private directory under a random name. */
const storeUpload = async (file, fields) => {
  await fs.mkdir(env.uploadDir, { recursive: true });
  const storedName = crypto.randomBytes(24).toString("hex") + file.detected.ext;
  await fs.writeFile(pathFor(storedName), file.buffer, { flag: "wx" });
  return Doc.create({
    ...fields,
    originalName: path.basename(file.originalname).slice(0, 150),
    storedName,
    mimeType: file.detected.mime,
    size: file.size,
  });
};

module.exports = { detectType, pathFor, storeUpload };
