export const STATUSES = ["Pending", "Escalated to Admin", "Assigned", "In Progress", "Resolved", "Closed"];
export const PRIORITIES = ["Low", "Medium", "High"];
export const CATEGORIES = ["General", "Noise", "Neighbour", "Plumbing", "Electrical", "Water supply", "Lift", "Parking", "Security", "Cleaning", "Billing", "Other"];
export const isOpen = (c) => !["Resolved", "Closed"].includes(c.status);
export const awaitsTenant = (c) => ["Assigned", "In Progress"].includes(c.status);
