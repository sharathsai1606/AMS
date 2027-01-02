import { Navigate, useLocation } from "react-router-dom";
import { homeFor, useAuth } from "../context/AuthContext";

/** Convenience only: the API enforces the same rules independently. */
export default function PrivateRoute({ role, children }) {
  const { user, ready, signedOut } = useAuth();
  const location = useLocation();
  if (!ready) return <div className="boot" role="status">Loading…</div>;
  if (!user) return <Navigate to="/login" replace state={signedOut ? null : { from: location.pathname }} />;
  if (user.role !== role) return <Navigate to={homeFor(user)} replace />;
  return children;
}
