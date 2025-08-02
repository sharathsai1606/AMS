import React from "react";

const MyUnits = () => {
  const units = [
    { flat: "101", tenant: "tenantA" },
    { flat: "102", tenant: "Vacant" },
    { flat: "103", tenant: "tenantB" }
  ];

  return (
    <ul style={{ listStyleType: "none", paddingLeft: 0 }}>
      {units.map((unit, index) => (
        <li key={index}>
          Flat {unit.flat} - {unit.tenant}
        </li>
      ))}
    </ul>
  );
};

export default MyUnits;
