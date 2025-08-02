import React, { useState, useEffect } from "react";
import Calendar from "react-calendar";
import '../../../node_modules/react-calendar/dist/Calendar.css';

const RentPaymentCalendar = () => {
  const [paidDates, setPaidDates] = useState([]);

  useEffect(() => {
    const mockPaidDates = [
      "2024-06-05",
      "2024-07-01",
      "2024-08-03",
    ];
    setPaidDates(mockPaidDates.map(date => new Date(date)));
  }, []);

  const tileContent = ({ date, view }) => {
    if (view === "month") {
      const isPaid = paidDates.some(
        (paid) => paid.toDateString() === date.toDateString()
      );
      return isPaid ? (
        <div
          style={{
            backgroundColor: "#4CAF50",
            borderRadius: "50%",
            width: "8px",
            height: "8px",
            margin: "auto",
            marginTop: "2px",
          }}
        ></div>
      ) : null;
    }
  };

  return (
    <div className="calendar-container">
      <h3 className="calendar-title">📅 Rent Payment Calendar</h3>
      <div className="calendar-box">
        <Calendar tileContent={tileContent} />
      </div>
      <p className="calendar-note">🟢 Green dots mark rent paid days.</p>
    </div>
  );
};

export default RentPaymentCalendar;
