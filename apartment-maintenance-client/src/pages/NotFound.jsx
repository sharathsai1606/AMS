import { Link } from "react-router-dom";
import { EmptyState } from "../components/ui";

export default function NotFound({ home = "/" }) {
  return (
    <EmptyState title="Page not found">
      The page you asked for does not exist. <Link to={home}>Return to the dashboard</Link>.
    </EmptyState>
  );
}
