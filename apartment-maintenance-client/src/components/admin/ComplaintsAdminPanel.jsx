import React from "react";

const ComplaintsAdminPanel = () => {
  return (
    <ul style={{ listStyleType: "none", paddingLeft: 0 }}>
      <li><strong>Flat 301:</strong> Water leak - <em>Pending</em></li>
      <li><strong>Flat 204:</strong> Power outage - <em>Assigned</em></li>
      <li><strong>Flat 105:</strong> Pest control - <em>Resolved</em></li>
    </ul>
  );
};

export default ComplaintsAdminPanel;
