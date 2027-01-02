const axios = require("axios");
const env = require("../config/env");
const { HttpError } = require("../utils/http");

const base = () =>
  env.paypal.apiBase ||
  (env.paypal.mode === "live" ? "https://api-m.paypal.com" : "https://api-m.sandbox.paypal.com");

const isConfigured = () => Boolean(env.paypal.clientId && env.paypal.secret);

let cached;

const accessToken = async () => {
  if (cached && cached.expires > Date.now()) return cached.token;
  const { data } = await axios.post(`${base()}/v1/oauth2/token`, "grant_type=client_credentials", {
    auth: { username: env.paypal.clientId, password: env.paypal.secret },
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    timeout: 15000,
  });
  cached = { token: data.access_token, expires: Date.now() + (data.expires_in - 60) * 1000 };
  return cached.token;
};

const call = async (method, url, body, requestId) => {
  if (!isConfigured()) throw new HttpError(503, "Online payments are not configured yet");
  try {
    const { data } = await axios({
      method,
      url: base() + url,
      data: body,
      timeout: 20000,
      headers: {
        Authorization: `Bearer ${await accessToken()}`,
        "Content-Type": "application/json",
        ...(requestId ? { "PayPal-Request-Id": requestId } : {}),
      },
    });
    return data;
  } catch (err) {
    const issue = err.response?.data?.details?.[0]?.issue;
    const error = new HttpError(502, "The payment provider rejected the request", issue || "GATEWAY_ERROR");
    if (!env.isTest) console.error("PayPal error:", err.response?.status, issue || err.message);
    throw error;
  }
};

module.exports = {
  isConfigured,
  createOrder: ({ amount, currency, reference, description, requestId }) =>
    call("post", "/v2/checkout/orders", {
      intent: "CAPTURE",
      purchase_units: [{ custom_id: reference, description, amount: { currency_code: currency, value: amount } }],
    }, requestId),
  captureOrder: (orderId, requestId) => call("post", `/v2/checkout/orders/${encodeURIComponent(orderId)}/capture`, {}, requestId),
  getOrder: (orderId) => call("get", `/v2/checkout/orders/${encodeURIComponent(orderId)}`),
};
