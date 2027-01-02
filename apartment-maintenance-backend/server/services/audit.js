const AuditLog = require("../models/AuditLog");

const audit = async (req, action, { entity, type, summary, actor } = {}) => {
  try {
    await AuditLog.create({
      actor: actor || req?.user?._id || null,
      action,
      entityType: type || entity?.constructor?.modelName || "",
      entityId: entity?._id || null,
      summary: summary || "",
      ip: req?.ip || "",
    });
  } catch (err) {
    console.error("Audit log error:", err.message);
  }
};

module.exports = audit;
