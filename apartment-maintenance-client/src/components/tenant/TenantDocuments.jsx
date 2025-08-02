// TenantDocuments.jsx
import React from "react";

const TenantDocuments = () => {
  const documents = [
    { id: 1, name: "Lease Agreement.pdf", url: "#" },
    { id: 2, name: "Rent Receipt - June 2024.pdf", url: "#" },
  ];

  return (
    <ul>
      {documents.map((doc) => (
        <li key={doc.id}>
          <a href={doc.url} target="_blank" rel="noopener noreferrer">{doc.name}</a>
        </li>
      ))}
    </ul>
  );
};

export default TenantDocuments;