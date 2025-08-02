// import React, { useEffect, useState } from "react";
// import API from "../../api/axios";
// import "./OwnerMaintenanceView.css";

// const OwnerMaintenanceView = () => {
//   const [records, setRecords] = useState([]);
//   const [error, setError] = useState(null);
//   const [loading, setLoading] = useState(true);

//   const fetchRecords = async () => {
//     const rawUser = localStorage.getItem("user");

//     if (!rawUser) {
//       setError("User not found or not logged in.");
//       setLoading(false);
//       return;
//     }

//     let user;
//     try {
//       user = JSON.parse(rawUser);
//     } catch (err) {
//       console.error("Failed to parse user from localStorage", err);
//       setError("Corrupted user session.");
//       setLoading(false);
//       return;
//     }

//     const userId = user._id || user.id;
//     if (!userId) {
//       console.warn("User object is missing id/_id:", user);
//       setError("User ID is missing.");
//       setLoading(false);
//       return;
//     }

//     try {
//       const res = await API.get(`/maintenance-records?ownerId=${userId}`);
//       setRecords(res.data);
//     } catch (err) {
//       console.error("Error fetching maintenance records:", err);
//       setError("Failed to fetch maintenance records.");
//     } finally {
//       setLoading(false);
//     }
//   };

//   useEffect(() => {
//     fetchRecords();
//   }, []);

//   if (loading) return <div className="p-4">Loading...</div>;

//   if (error) return <div className="p-4 text-red-500">{error}</div>;

//   return (
//     <div className="p-4">
//       <h2 className="text-xl font-semibold mb-4">Your Maintenance Dues</h2>
//       {records.length === 0 ? (
//         <p>No maintenance dues found.</p>
//       ) : (
//         <table className="table-auto w-full border-collapse border">
//           <thead>
//             <tr>
//               <th className="border px-4 py-2">Month</th>
//               <th className="border px-4 py-2">Amount</th>
//               <th className="border px-4 py-2">Due Date</th>
//               <th className="border px-4 py-2">Status</th>
//             </tr>
//           </thead>
//           <tbody>
//             {records.map((r) => (
//               <tr key={r._id}>
//                 <td className="border px-4 py-2">{r.scheduleId?.month}</td>
//                 <td className="border px-4 py-2">₹{r.scheduleId?.amount}</td>
//                 <td className="border px-4 py-2">
//                   {new Date(r.scheduleId?.dueDate).toLocaleDateString()}
//                 </td>
//                 <td className="border px-4 py-2">
//                   {r.paid ? "Paid" : "Unpaid"}
//                 </td>
//               </tr>
//             ))}
//           </tbody>
//         </table>
//       )}
//     </div>
//   );
// };

// export default OwnerMaintenanceView;
import React, { useEffect, useState } from "react";
import API from "../../api/axios";

const OwnerMaintenanceView = () => {
  const [records, setRecords] = useState([]);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);

  const fetchRecords = async () => {
    const rawUser = localStorage.getItem("user");

    if (!rawUser) {
      setError("User not found or not logged in.");
      setLoading(false);
      return;
    }

    let user;
    try {
      user = JSON.parse(rawUser);
    } catch (err) {
      console.error("Failed to parse user from localStorage", err);
      setError("Corrupted user session.");
      setLoading(false);
      return;
    }

    const userId = user._id || user.id;
    if (!userId) {
      console.warn("User object is missing id/_id:", user);
      setError("User ID is missing.");
      setLoading(false);
      return;
    }

    try {
      const res = await API.get(`/maintenance-records?ownerId=${userId}`);
      setRecords(res.data);
    } catch (err) {
      console.error("Error fetching maintenance records:", err);
      setError("Failed to fetch maintenance records.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRecords();
  }, []);

  if (loading)
    return (
      <div style={{ padding: "1rem", fontFamily: "Times New Roman" }}>
        Loading...
      </div>
    );

  if (error)
    return (
      <div
        style={{ padding: "1rem", color: "red", fontFamily: "Times New Roman" }}
      >
        {error}
      </div>
    );

  return (
    <div
      style={{
        padding: "2rem",
        fontFamily: "Times New Roman",
        background: "linear-gradient(to bottom right, #e0ecf3, #6e7880)",
        borderRadius: "10px",
        boxShadow: "0 0 12px rgba(0,0,0,0.1)",
        margin: "2rem",
        maxWidth: "1000px",
      }}
    >
      <h2
        style={{ fontSize: "1.5rem", marginBottom: "1rem", color: "#1a1a1a" }}
      >
        Your Maintenance Dues
      </h2>

      {records.length === 0 ? (
        <p>No maintenance dues found.</p>
      ) : (
        <table
          style={{
            width: "100%",
            borderCollapse: "collapse",
            fontSize: "1rem",
            backgroundColor: "#ffffff",
            borderRadius: "8px",
            overflow: "hidden",
          }}
        >
          <thead>
            <tr style={{ backgroundColor: "#f2f2f2", color: "#333" }}>
              <th style={thStyle}>Month</th>
              <th style={thStyle}>Amount</th>
              <th style={thStyle}>Due Date</th>
              <th style={thStyle}>Status</th>
            </tr>
          </thead>
          <tbody>
            {records.map((r, index) => (
              <tr
                key={r._id}
                style={{
                  backgroundColor: index % 2 === 0 ? "#fafafa" : "#e6edf2",
                  transition: "background 0.3s ease",
                }}
              >
                <td style={tdStyle}>{r.scheduleId?.month}</td>
                <td style={tdStyle}>₹{r.scheduleId?.amount}</td>
                <td style={tdStyle}>
                  {new Date(r.scheduleId?.dueDate).toLocaleDateString()}
                </td>
                <td
                  style={{
                    ...tdStyle,
                    fontWeight: "bold",
                    color: r.paid ? "green" : "red",
                  }}
                >
                  {r.paid ? "Paid" : "Unpaid"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
};

// Inline reusable styles
const thStyle = {
  padding: "12px 16px",
  borderBottom: "2px solid #ccc",
  textAlign: "left",
  fontWeight: "bold",
};

const tdStyle = {
  padding: "10px 16px",
  borderBottom: "1px solid #ccc",
};

export default OwnerMaintenanceView;
