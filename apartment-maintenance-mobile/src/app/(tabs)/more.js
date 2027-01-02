import { router } from "expo-router";
import { useAuth } from "../../lib/auth";
import { Button, Card, confirm, Muted, Screen, Strong } from "../../ui";

export default function More() {
  const { user, logout } = useAuth();
  // Repairs and complaints that have no tab of their own for this role.
  const links = [
    ["notifications-outline", "Notifications", "/notifications"],
    ...(user.role === "admin" ? [["construct-outline", "Repair requests", "/repairs"]] : []),
    ...(["admin", "owner"].includes(user.role) ? [["chatbox-ellipses-outline", "Complaints", "/complaints"]] : []),
  ];

  return (
    <Screen>
      <Card>
        <Strong>{user.name}</Strong>
        <Muted>{user.email}</Muted>
        <Muted>{user.role === "admin" ? "Committee" : user.role.replace(/^\w/, (c) => c.toUpperCase())}{user.flatNumber ? ` · Flat ${user.flatNumber}` : ""}</Muted>
      </Card>
      {links.map(([icon, title, path]) => (
        <Button key={path} kind="secondary" icon={icon} title={title} onPress={() => router.push(path)} />
      ))}
      <Muted>Flats, members, documents, disputes and settings are managed on the website.</Muted>
      <Button kind="danger" icon="log-out-outline" title="Sign out" onPress={() => confirm("Sign out?", "You will need your password to sign in again.", logout)} />
    </Screen>
  );
}
