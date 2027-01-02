const crypto = require("crypto");
const env = require("../config/env");
const Payment = require("../models/Payment");
const Counter = require("../models/Counter");
const Tenancy = require("../models/Tenancy");
const paypal = require("../services/paypal");
const audit = require("../services/audit");
const { notify } = require("../services/notify");
const { flatLabel } = require("../services/access");
const { rentSchedule, unpaidMonths } = require("../services/rent");
const { periodLabel } = require("../utils/dates");
const { badRequest, conflict, notFound, HttpError } = require("../utils/http");

const toGateway = (inr) =>
  env.paypal.currency === "INR" ? inr.toFixed(2) : (inr / env.paypal.inrPerUnit).toFixed(2);

const config = (req, res) =>
  res.json({
    configured: paypal.isConfigured(),
    clientId: paypal.isConfigured() ? env.paypal.clientId : null,
    currency: env.paypal.currency,
    inrPerUnit: env.paypal.inrPerUnit,
    mode: env.paypal.mode,
  });

/** The server picks the month and the amount; the client cannot influence either total. */
const createOrder = async (req, res) => {
  const tenancy = await Tenancy.findOne({ tenant: req.user._id, status: "active" }).populate("property");
  if (!tenancy) throw badRequest("You have no active tenancy to pay rent for");

  const unpaid = unpaidMonths(await rentSchedule(tenancy));
  const month = req.body.period ? unpaid.find((m) => m.period === req.body.period) : unpaid[0];
  if (!month) throw conflict("There is no rent outstanding for that period");
  if (tenancy.rent <= 0) throw badRequest("Rent has not been set for your flat");

  const gatewayAmount = toGateway(tenancy.rent);
  const reusable = await Payment.findOne({
    tenancy: tenancy._id,
    period: month.period,
    status: "created",
    gatewayAmount,
    createdAt: { $gt: new Date(Date.now() - 3600000) },
  });
  if (reusable) return res.json({ orderID: reusable.orderId, paymentId: reusable._id });

  const payment = new Payment({
    type: "rent",
    payer: req.user._id,
    owner: tenancy.owner,
    property: tenancy.property._id,
    flatNumber: flatLabel(tenancy.property),
    tenancy: tenancy._id,
    period: month.period,
    amount: tenancy.rent,
    gatewayAmount,
    gatewayCurrency: env.paypal.currency,
    method: "paypal",
  });
  const order = await paypal.createOrder({
    amount: gatewayAmount,
    currency: env.paypal.currency,
    reference: String(payment._id),
    description: `Rent ${periodLabel(month.period)} - flat ${payment.flatNumber}`,
    requestId: String(payment._id),
  });
  payment.orderId = order.id;
  await payment.save();
  res.status(201).json({ orderID: order.id, paymentId: payment._id });
};

const captureOf = (order) => order?.purchase_units?.[0]?.payments?.captures?.[0];

const fail = async (payment, reason) => {
  payment.status = "failed";
  payment.failureReason = reason;
  await payment.save();
  await notify(payment.payer, { type: "payment", title: "Payment failed", message: `Your rent payment for ${periodLabel(payment.period)} did not go through.`, relatedEntityId: payment._id, relatedEntityType: "Payment" });
};

const done = (res, payment) => res.json({ status: "success", payment });

const captureOrder = async (req, res) => {
  const payment = await Payment.findOne({ orderId: req.body.orderID, payer: req.user._id });
  if (!payment) throw notFound("Payment order");
  if (payment.status === "completed") return done(res, payment); // safe to retry

  if (await Payment.exists({ tenancy: payment.tenancy, period: payment.period, type: "rent", status: "completed" })) {
    throw conflict("This month's rent has already been paid");
  }

  let order;
  try {
    order = await paypal.captureOrder(payment.orderId, crypto.createHash("sha256").update(payment.orderId).digest("hex").slice(0, 36));
  } catch (err) {
    if (err.code === "ORDER_ALREADY_CAPTURED") order = await paypal.getOrder(payment.orderId);
    else {
      if (err.status === 502 && err.code !== "ORDER_NOT_APPROVED") await fail(payment, err.code || "GATEWAY_ERROR");
      throw err;
    }
  }

  const capture = captureOf(order);
  if (order.status !== "COMPLETED" || capture?.status !== "COMPLETED") {
    if (capture?.status === "PENDING") {
      payment.status = "pending";
      payment.captureId = capture.id;
      await payment.save();
      return res.status(202).json({ status: "pending", payment });
    }
    await fail(payment, capture?.status || order.status || "NOT_COMPLETED");
    throw new HttpError(402, "The payment was not completed");
  }
  if (capture.amount?.value !== payment.gatewayAmount || capture.amount?.currency_code !== payment.gatewayCurrency) {
    await fail(payment, "AMOUNT_MISMATCH");
    await audit(req, "payment.amount_mismatch", { entity: payment, summary: `Capture ${capture.id} needs manual review` });
    throw new HttpError(402, "The captured amount did not match. Please contact the administrator.");
  }

  payment.status = "completed";
  payment.captureId = capture.id;
  payment.paidAt = new Date();
  payment.receiptNo = await Counter.next("RCT");
  payment.failureReason = "";
  await payment.save();

  const label = periodLabel(payment.period);
  await notify(payment.payer, { type: "payment", title: "Payment confirmed", message: `Rent for ${label} was received.`, relatedEntityId: payment._id, relatedEntityType: "Payment" });
  await notify(payment.owner, { type: "payment", title: "Rent received", message: `${req.user.name} paid rent for ${label} (flat ${payment.flatNumber}).`, relatedEntityId: payment._id, relatedEntityType: "Payment" });
  await audit(req, "payment.completed", { entity: payment, summary: `Rent ${label}, flat ${payment.flatNumber}` });
  done(res, payment);
};

const cancelOrder = async (req, res) => {
  const payment = await Payment.findOne({ orderId: req.body.orderID, payer: req.user._id, status: "created" });
  if (payment) {
    payment.status = "failed";
    payment.failureReason = "CANCELLED_BY_USER";
    await payment.save();
  }
  res.json({ message: "Payment cancelled" });
};

module.exports = { config, createOrder, captureOrder, cancelOrder };
