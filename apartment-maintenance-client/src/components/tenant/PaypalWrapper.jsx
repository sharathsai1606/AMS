import { PayPalScriptProvider } from "@paypal/react-paypal-js";

const PayPalWrapper = ({ children }) => {
  const clientId = import.meta.env.VITE_PAYPAL_CLIENT_ID;

  if (!clientId) {
    console.error("❌ PayPal Client ID is missing!");
    return null;
  }

  return (
    <PayPalScriptProvider
      options={{
        "client-id": clientId,
        currency: "USD",
        intent: "capture",
        components: "buttons",
        "buyer-country": "IN", // optional — works without it too
      }}
    >
      {children}
    </PayPalScriptProvider>
  );
};

export default PayPalWrapper;
