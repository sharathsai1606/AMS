// server/controllers/paypalController.js
const axios = require('axios');

const PAYPAL_BASE =
  process.env.PAYPAL_MODE === 'sandbox'
    ? 'https://api-m.sandbox.paypal.com'
    : 'https://api-m.paypal.com';

const auth = Buffer.from(
  `${process.env.PAYPAL_CLIENT_ID}:${process.env.PAYPAL_CLIENT_SECRET}`
).toString('base64');

const createOrder = async (req, res) => {
  try {
    console.log("🔐 Using PayPal credentials:");
    console.log("Client ID:", process.env.PAYPAL_CLIENT_ID);
    console.log("Secret present:", !!process.env.PAYPAL_CLIENT_SECRET);
    console.log("PayPal Mode:", PAYPAL_BASE);

    const response = await axios.post(
      `${PAYPAL_BASE}/v2/checkout/orders`,
      {
        intent: 'CAPTURE',
        purchase_units: [
          {
            amount: {
              currency_code: 'USD',
              value: req.body.amount || '10.00',
            },
          },
        ],
      },
      {
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Basic ${auth}`,
        },
      }
    );
    console.log("💬 PayPal Create Order Response:", response.data);
    res.json({ orderID: response.data.id });
  } catch (err) {
    console.error(err.response?.data || err.message);
    res.status(500).json({ error: 'Failed to create PayPal order' });
  }
};

const captureOrder = async (req, res) => {
  const { orderID } = req.body;
  if (!orderID) {
    return res.status(400).json({ error: 'Missing orderID' });
  }

  try {
    const response = await axios.post(
      `${PAYPAL_BASE}/v2/checkout/orders/${orderID}/capture`,
      {},
      {
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Basic ${auth}`,
        },
      }
    );
    res.json({ status: 'success', details: response.data });
  } catch (err) {
    console.error("❌ Capture failed:", err.response?.data || err.message);
    res.status(500).json({ error: 'Failed to capture PayPal order' });
  }
};


module.exports = { createOrder, captureOrder };
