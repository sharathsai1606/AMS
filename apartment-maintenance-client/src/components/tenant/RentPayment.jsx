import React, { useEffect, useState } from "react";
import { PayPalButtons } from "@paypal/react-paypal-js";
import API from "../../api/axios";

const RentPayment = () => {
  const [rentInfo, setRentInfo] = useState(null);
  const [paid, setPaid] = useState(false);
  const [loading, setLoading] = useState(true);

  const USD_CONVERSION_RATE = 83; // TODO: ideally fetch this from backend

  useEffect(() => {
    const user = JSON.parse(localStorage.getItem("user"));
    const token = localStorage.getItem("token");

    if (!user?.name || !token) {
      console.warn("⚠️ tenant name or token not found in localStorage");
      setLoading(false);
      return;
    }

    const fetchRentDetails = async () => {
      try {
        const res = await API.get(
          `/tenants/payment-details/${encodeURIComponent(user.name)}`,
          {
            headers: { Authorization: `Bearer ${token}` },
          }
        );
        setRentInfo(res.data);
      } catch (err) {
        console.error("❌ Failed to fetch rent details", err);
      } finally {
        setLoading(false);
      }
    };

    fetchRentDetails();
  }, []);

  const handlePaymentRecord = async (transactionId) => {
    const user = JSON.parse(localStorage.getItem("user"));
    const token = localStorage.getItem("token");

    if (!user?.flatNumber || !token) {
      console.warn("⚠️ flatNumber or token missing.");
      return;
    }

    if (!rentInfo) {
      console.warn("⚠️ rentInfo missing, cannot record payment.");
      return;
    }

    const today = new Date();
    const month = today.toLocaleString("default", {
      month: "long",
      year: "numeric",
    });
    const dueDate = new Date(today.getFullYear(), today.getMonth(), 5);

    const maintenancePayload = {
      flatNumber: user.flatNumber,
      month,
      amount: rentInfo.rent,
      paid: true,
      dueDate: dueDate.toISOString(),
      remarks: `Paid via PayPal, Transaction ID: ${transactionId}`,
      transactionId,
    };

    try {
      await API.post("/maintenance", maintenancePayload, {
        headers: { Authorization: `Bearer ${token}` },
      });
      console.log("✅ Maintenance payment recorded.");
    } catch (error) {
      console.error("❌ Failed to store maintenance record:", error);
    }
  };

  return (
    <div style={styles.card}>
      <p style={styles.rentText}>
        {loading ? (
          "Loading rent details..."
        ) : rentInfo ? (
          <>
            <strong>Monthly Rent:</strong> ₹{rentInfo.rent}
          </>
        ) : (
          "⚠️ Could not load rent details."
        )}
      </p>

      {loading ? (
        <p style={styles.status}>🔄 Loading PayPal...</p>
      ) : paid ? (
        <p style={styles.success}>✅ Payment completed!</p>
      ) : rentInfo ? (
        <div style={styles.paypalContainer}>
          <PayPalButtons
          /** You must wrap your app (higher up) with <PayPalScriptProvider options={{ clientId: '...' }}> */
            style={{ layout: "vertical", color: "gold", label: "paypal" }}
            createOrder={async () => {
              try {
                const usdAmount = (rentInfo.rent / USD_CONVERSION_RATE).toFixed(2);
                const res = await API.post("/paypal/create-order", {
                  amount: usdAmount,
                });

                return res.data.orderID; // Return the PayPal Order ID that your backend created
              } catch (err) {
                console.error("❌ Failed to create PayPal order", err);
                alert("Could not initiate PayPal payment. Please try again.");
                throw err; // ensure PayPal flow knows it failed
              }
            }}
            onApprove={async (data) => {
              try {
                const res = await API.post("/paypal/capture-order", {
                  orderID: data.orderID,
                });
                console.log("✅ Payment Captured:", res.data);
                setPaid(true);
                const transactionId =
                  res?.data?.details?.id || res?.data?.id || data.orderID;
                await handlePaymentRecord(transactionId);
              } catch (error) {
                console.error("❌ Error capturing order from backend:", error);
                alert("Something went wrong during payment capture.");
              }
            }}
            onError={(err) => {
              console.error("❌ PayPal Checkout Error:", err);
              alert("PayPal payment failed. Please try again.");
            }}
          />
        </div>
      ) : null}
    </div>
  );
};

const styles = {
  card: {
    padding: "1.5rem",
    backgroundColor: "#f9f9f9",
    borderRadius: "12px",
    boxShadow: "0 2px 8px rgba(0,0,0,0.1)",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
  },
  rentText: {
    fontSize: "1.1rem",
    marginBottom: "1.2rem",
    color: "#444",
  },
  status: {
    fontStyle: "italic",
    color: "#888",
  },
  success: {
    color: "green",
    fontWeight: "bold",
  },
  paypalContainer: {
    width: "100%",
    maxWidth: "400px",
  },
};

export default RentPayment;
