// Every figure here is computed from database records.
const User = require("../models/User");
const Property = require("../models/Property");
const Tenancy = require("../models/Tenancy");
const Complaint = require("../models/Complaint");
const Dispute = require("../models/Dispute");
const MaintenanceRecord = require("../models/MaintenanceRecord");
const MaintenanceRequest = require("../models/MaintenanceRequest");
const Payment = require("../models/Payment");
const Expense = require("../models/Expense");
const AuditLog = require("../models/AuditLog");
const Notification = require("../models/Notification");
const env = require("../config/env");
const access = require("../services/access");
const ledger = require("../services/ledger");
const { rentSchedule, unpaidMonths } = require("../services/rent");
const { ownerRent } = require("./paymentController");
const { round } = require("../utils/amounts");
const { recentPeriods, periodLabel, periodOf, dueDateFor, addMonths } = require("../utils/dates");

const OPEN_COMPLAINT = { status: { $nin: ["Resolved", "Closed"] } };
const OPEN_DISPUTE = { status: { $in: ["Open", "In Review"] } };
const ACTIVE_REQUEST = { status: { $nin: ["Resolved", "Closed"] } };

const month = (field) => ({ $dateToString: { format: "%Y-%m", date: field, timezone: env.timezone } });
const byKey = (rows) => new Map(rows.map((r) => [r._id, r]));
const recordAmount = { $ifNull: ["$amount", { $ifNull: [{ $first: "$schedule.amount" }, 0] }] };

const maintenanceTotals = async (match = {}) => {
  const rows = await MaintenanceRecord.aggregate([
    { $match: match },
    { $lookup: { from: "maintenanceschedules", localField: "scheduleId", foreignField: "_id", as: "schedule" } },
    // Records from before part payments have no paidAmount: paid means paid in full.
    { $addFields: { charged: recordAmount } },
    { $addFields: { received: { $ifNull: ["$paidAmount", { $cond: ["$paid", "$charged", 0] }] } } },
    {
      $group: {
        _id: "$paid",
        received: { $sum: "$received" },
        due: { $sum: { $max: [{ $subtract: ["$charged", "$received"] }, 0] } },
        count: { $sum: 1 },
      },
    },
  ]);
  const map = byKey(rows);
  return {
    collected: round(rows.reduce((s, r) => s + r.received, 0)),
    outstanding: round(rows.reduce((s, r) => s + r.due, 0)),
    paidCount: map.get(true)?.count || 0,
    unpaidCount: map.get(false)?.count || 0,
  };
};

const recentNotifications = (user) => Notification.find({ recipient: user._id }).sort({ createdAt: -1 }).limit(5);

const admin = async () => {
  const periods = recentPeriods(6);
  const since = new Date(`${periods[0]}-01T00:00:00Z`);
  const rented = await Tenancy.find({ status: "active" }).distinct("property");
  const notDone = { ...ACTIVE_REQUEST, expectedResolutionAt: { $lt: new Date() } };

  const [
    totalFlats, totalOwners, totalTenants, occupiedFlats, maintenance, openComplaints, pendingDisputes,
    activeRequests, overdueRequests, collections, complaintStatus, expenses, raised, resolved, activity,
  ] = await Promise.all([
    Property.countDocuments({ isActive: true }),
    User.countDocuments({ role: "owner", isActive: { $ne: false } }),
    User.countDocuments({ role: "tenant", isActive: { $ne: false } }),
    Property.countDocuments({ isActive: true, $or: [{ _id: { $in: rented } }, { ownerOccupied: true }] }),
    maintenanceTotals(),
    Complaint.countDocuments(OPEN_COMPLAINT),
    Dispute.countDocuments(OPEN_DISPUTE),
    MaintenanceRequest.countDocuments(ACTIVE_REQUEST),
    MaintenanceRequest.countDocuments(notDone),
    Payment.aggregate([
      { $match: { status: "completed", paidAt: { $gte: since } } },
      { $group: { _id: { period: month("$paidAt"), type: "$type" }, amount: { $sum: "$amount" } } },
    ]),
    Complaint.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }, { $sort: { _id: 1 } }]),
    Expense.aggregate([
      { $match: { voidedAt: null, expenseDate: { $gte: since } } },
      { $group: { _id: month("$expenseDate"), amount: { $sum: "$amount" } } },
    ]),
    MaintenanceRequest.aggregate([{ $match: { createdAt: { $gte: since } } }, { $group: { _id: month("$createdAt"), count: { $sum: 1 } } }]),
    MaintenanceRequest.aggregate([{ $match: { resolvedAt: { $gte: since } } }, { $group: { _id: month("$resolvedAt"), count: { $sum: 1 } } }]),
    AuditLog.find().sort({ createdAt: -1 }).limit(10).populate("actor", "name role"),
  ]);

  const amountFor = (period, type) => collections.find((c) => c._id.period === period && c._id.type === type)?.amount || 0;
  const [expenseMap, raisedMap, resolvedMap] = [byKey(expenses), byKey(raised), byKey(resolved)];

  return {
    stats: {
      balance: await ledger.balance(),
      totalFlats, totalOwners, totalTenants, occupiedFlats,
      vacantFlats: totalFlats - occupiedFlats,
      maintenanceCollected: maintenance.collected,
      maintenanceOutstanding: maintenance.outstanding,
      openComplaints, pendingDisputes, activeRequests, overdueRequests,
    },
    charts: {
      collections: periods.map((p) => ({ label: periodLabel(p), maintenance: amountFor(p, "maintenance"), rent: amountFor(p, "rent") })),
      paidVsUnpaid: [
        { name: "Paid", value: maintenance.paidCount },
        { name: "Unpaid", value: maintenance.unpaidCount },
      ],
      complaintStatus: complaintStatus.map((c) => ({ name: c._id, value: c.count })),
      expenses: periods.map((p) => ({ label: periodLabel(p), amount: expenseMap.get(p)?.amount || 0 })),
      occupancy: [
        { name: "Occupied", value: occupiedFlats },
        { name: "Vacant", value: totalFlats - occupiedFlats },
      ],
      requestTrend: periods.map((p) => ({ label: periodLabel(p), raised: raisedMap.get(p)?.count || 0, resolved: resolvedMap.get(p)?.count || 0 })),
    },
    recentActivity: activity.map((a) => ({
      _id: a._id, action: a.action, summary: a.summary, actor: a.actor?.name || "System", at: a.createdAt,
    })),
  };
};

const owner = async (user) => {
  const properties = (await access.ownedProperties(user._id)).filter((p) => p.isActive);
  const tenancies = await Tenancy.find({ owner: user._id, status: "active" });
  const rented = new Set(tenancies.map((t) => String(t.property)));
  const occupied = properties.filter((p) => rented.has(String(p._id)) || p.ownerOccupied).length;
  const rent = await ownerRent(user._id);
  const current = rent.months.find((m) => m.period === periodOf());
  const [maintenance, activeComplaints, activeDisputes] = await Promise.all([
    maintenanceTotals({ ownerId: user._id }),
    Complaint.countDocuments({ $and: [await access.complaintScope(user), OPEN_COMPLAINT] }),
    Dispute.countDocuments({ ...OPEN_DISPUTE, $or: [{ raisedBy: user._id }, { against: user._id }] }),
  ]);
  return {
    stats: {
      balance: properties.length ? await ledger.balance() : null,
      ownedFlats: properties.length,
      occupiedFlats: occupied,
      vacantFlats: properties.length - occupied,
      activeTenants: tenancies.length,
      rentReceived: current?.received || 0,
      pendingRent: rent.months.reduce((s, m) => s + m.pending, 0),
      maintenanceDue: maintenance.outstanding,
      activeComplaints,
      activeDisputes,
    },
    charts: { rent: rent.months.slice(-6).map(({ label, received, pending }) => ({ label, received, pending })) },
    notifications: await recentNotifications(user),
  };
};

const tenant = async (user) => {
  const tenancy = await access.activeTenancy(user._id);
  const months = tenancy ? await rentSchedule(tenancy) : [];
  const unpaid = unpaidMonths(months);
  let nextDueDate = null;
  if (tenancy) {
    const current = months.find((m) => m.period === periodOf());
    nextDueDate = unpaid[0]?.dueDate || dueDateFor(addMonths(periodOf(), current ? 1 : 0), tenancy.dueDay);
  }
  const [activeComplaints, activeRequests] = await Promise.all([
    Complaint.countDocuments({ raisedBy: user._id, ...OPEN_COMPLAINT }),
    MaintenanceRequest.countDocuments({ raisedBy: user._id, ...ACTIVE_REQUEST }),
  ]);
  return {
    stats: {
      balance: tenancy ? await ledger.balance() : null,
      flat: tenancy?.property ? access.flatLabel(tenancy.property) : null,
      monthlyRent: tenancy?.rent ?? null,
      nextDueDate,
      pendingAmount: unpaid.reduce((s, m) => s + m.amount, 0),
      pendingMonths: unpaid.length,
      activeComplaints,
      activeRequests,
    },
    months: months.slice(-12),
    notifications: await recentNotifications(user),
  };
};

const staff = async (user) => {
  const mine = { assignee: user._id };
  const startOfMonth = new Date(`${periodOf()}-01T00:00:00Z`);
  const [assigned, awaiting, inProgress, overdue, resolvedThisMonth, queue, complaints] = await Promise.all([
    MaintenanceRequest.countDocuments({ ...mine, ...ACTIVE_REQUEST }),
    MaintenanceRequest.countDocuments({ ...mine, status: "Assigned", acceptedAt: null }),
    MaintenanceRequest.countDocuments({ ...mine, status: "In Progress" }),
    MaintenanceRequest.countDocuments({ ...mine, ...ACTIVE_REQUEST, expectedResolutionAt: { $lt: new Date() } }),
    MaintenanceRequest.countDocuments({ ...mine, resolvedAt: { $gte: startOfMonth } }),
    MaintenanceRequest.find({ ...mine, ...ACTIVE_REQUEST })
      .sort({ expectedResolutionAt: 1 })
      .limit(8)
      .select("requestNo title flatNumber priority status expectedResolutionAt"),
    Complaint.countDocuments({ ...mine, ...OPEN_COMPLAINT }),
  ]);
  return {
    stats: { assigned, awaitingAcceptance: awaiting, inProgress, overdue, resolvedThisMonth, openComplaints: complaints },
    queue,
    notifications: await recentNotifications(user),
  };
};

const builders = { admin, owner, tenant, staff };

exports.get = async (req, res) => res.json(await builders[req.user.role](req.user));
