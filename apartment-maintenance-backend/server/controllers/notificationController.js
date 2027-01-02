const Notification = require("../models/Notification");
const { notFound, paginate } = require("../utils/http");

const mine = (req) => ({ recipient: req.user._id });
const unreadCount = (req) => Notification.countDocuments({ ...mine(req), isRead: false });

const list = async (req, res) => {
  const filter = mine(req);
  if (req.valid.query.unread === "yes") filter.isRead = false;
  const result = await paginate(Notification, filter, req.valid.query);
  res.json({ ...result, unread: await unreadCount(req) });
};

const count = async (req, res) => res.json({ unread: await unreadCount(req) });

const markRead = async (req, res) => {
  const note = await Notification.findOneAndUpdate({ _id: req.params.id, ...mine(req) }, { isRead: true }, { returnDocument: "after" });
  if (!note) throw notFound("Notification");
  res.json({ notification: note, unread: await unreadCount(req) });
};

const markAllRead = async (req, res) => {
  await Notification.updateMany({ ...mine(req), isRead: false }, { isRead: true });
  res.json({ unread: 0 });
};

module.exports = { list, count, markRead, markAllRead };
