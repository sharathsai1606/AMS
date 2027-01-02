import { Tabs } from "expo-router/js-tabs";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useAuth } from "../../lib/auth";
import { colors } from "../../ui";

const SCREENS = [
  ["index", "Home", "grid-outline"],
  ["accounts", "Accounts", "book-outline"],
  ["fees", "Fees", "wallet-outline"],
  ["expenses", "Expenses", "receipt-outline"],
  ["repairs", "Repairs", "construct-outline"],
  ["complaints", "Complaints", "chatbox-ellipses-outline"],
  ["more", "More", "menu-outline"],
];

// The same choices as the website's bottom bar. Everything else is under "More".
const TABS = {
  admin: ["index", "accounts", "fees", "expenses", "more"],
  owner: ["index", "accounts", "fees", "repairs", "more"],
  tenant: ["index", "accounts", "repairs", "complaints", "more"],
  staff: ["index", "repairs", "complaints", "more"],
};

export default function TabLayout() {
  const { user } = useAuth();
  if (!user) return null;
  const shown = TABS[user.role] || TABS.tenant;

  return (
    <Tabs screenOptions={{ tabBarActiveTintColor: colors.blue }}>
      {SCREENS.map(([name, title, icon]) => (
        <Tabs.Screen
          key={name}
          name={name}
          options={{
            title,
            href: shown.includes(name) ? undefined : null,
            tabBarIcon: ({ color, size }) => <Ionicons name={icon} color={color} size={size} />,
          }}
        />
      ))}
    </Tabs>
  );
}
