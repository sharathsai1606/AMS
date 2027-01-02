import { useSyncExternalStore } from "react";
import { Smartphone } from "lucide-react";
import { canInstall, install, isInstalled, isIos, subscribeInstall } from "../pwa";

/** Offers to put the app on the home screen, where the device allows it. */
export default function InstallApp() {
  const ready = useSyncExternalStore(subscribeInstall, canInstall);
  if (isInstalled()) return null;
  if (ready) {
    return (
      <button type="button" className="btn btn-secondary btn-block" onClick={install}>
        <Smartphone size={16} /> Install the app on this device
      </button>
    );
  }
  // iPhones have no prompt; the person adds it from the Share menu.
  if (isIos()) return <p className="muted">To install: tap the Share button, then “Add to Home Screen”.</p>;
  return null;
}
