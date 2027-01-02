const router = require("express").Router();
const Setting = require("../models/Setting");
const AuditLog = require("../models/AuditLog");
const audit = require("../services/audit");
const { paginate } = require("../utils/http");
const { authenticate, authorize } = require("../middleware/auth");
const { z, validate, text, optionalText, money, paging } = require("../middleware/validate");

const hours = z.coerce.number().int().min(1).max(8760);

router.use(authenticate);

router.get("/", async (req, res) => res.json({ settings: await Setting.current() }));

router.put(
  "/",
  authorize("admin"),
  validate({
    body: {
      apartmentName: text(100),
      supportEmail: optionalText(200),
      supportPhone: optionalText(30),
      defaultMaintenanceAmount: money,
      defaultRentDueDay: z.coerce.number().int().min(1).max(31),
      slaHours: z.object({ Urgent: hours, High: hours, Medium: hours, Low: hours }),
    },
  }),
  async (req, res) => {
    const settings = await Setting.current();
    settings.set(req.body);
    await settings.save();
    await audit(req, "settings.updated", { entity: settings, summary: "Application settings changed" });
    res.json({ message: "Settings saved", settings });
  }
);

router.get("/audit-log", authorize("admin"), validate({ query: paging }), async (req, res) => {
  res.json(await paginate(AuditLog, {}, req.valid.query, { populate: [{ path: "actor", select: "name role" }] }));
});

module.exports = router;
