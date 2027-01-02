import { useSyncExternalStore } from "react";
import { WifiOff } from "lucide-react";

const subscribe = (listener) => {
  window.addEventListener("online", listener);
  window.addEventListener("offline", listener);
  return () => {
    window.removeEventListener("online", listener);
    window.removeEventListener("offline", listener);
  };
};

export default function OfflineNotice() {
  const online = useSyncExternalStore(subscribe, () => window.navigator.onLine);
  if (online) return null;
  return (
    <div className="offline" role="status">
      <WifiOff size={15} aria-hidden="true" /> You are offline. Nothing can be loaded or saved until you reconnect.
    </div>
  );
}
