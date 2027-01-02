import { useCallback, useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { Bell, LogOut, Menu, UserCircle } from "lucide-react";
import API from "../../api/axios";
import { useAuth } from "../../context/AuthContext";
import { navFor, tabsFor, baseFor, notificationUrl } from "./navigation";
import ErrorBoundary from "../ErrorBoundary";
import { dateTime } from "../../utils/format";

function Dropdown({ trigger, children, narrow }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const { pathname } = useLocation();
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => (e.type === "keydown" ? e.key === "Escape" : !ref.current.contains(e.target)) && setOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);
  return (
    <div className="dropdown" ref={ref}>
      {trigger({ open, toggle: () => setOpen((o) => !o) })}
      {open && <div className={`dropdown-panel ${narrow ? "narrow" : ""}`}>{children}</div>}
    </div>
  );
}

function NotificationBell({ role }) {
  const [state, setState] = useState({ unread: 0, items: [] });
  const { pathname } = useLocation();
  const navigate = useNavigate();

  const load = useCallback(() => {
    API.get("/notifications", { params: { limit: 6 } }).then((res) => setState(res.data)).catch(() => {});
  }, []);

  useEffect(() => {
    load();
    const timer = setInterval(load, 60000);
    window.addEventListener("notifications:changed", load);
    return () => {
      clearInterval(timer);
      window.removeEventListener("notifications:changed", load);
    };
  }, [load, pathname]);

  const open = async (n) => {
    if (!n.isRead) await API.patch(`/notifications/${n._id}/read`).catch(() => {});
    load();
    navigate(notificationUrl(role, n));
  };

  return (
    <Dropdown
      trigger={({ open: isOpen, toggle }) => (
        <>
          <button type="button" className="icon-btn" onClick={toggle} aria-expanded={isOpen} aria-label={`Notifications, ${state.unread} unread`}>
            <Bell size={19} />
          </button>
          {state.unread > 0 && <span className="bell-count">{state.unread > 99 ? "99+" : state.unread}</span>}
        </>
      )}
    >
      <div className="dropdown-head">
        <strong>Notifications</strong>
        {state.unread > 0 && (
          <button type="button" className="link-btn" onClick={() => API.patch("/notifications/read-all").then(load)}>
            Mark all as read
          </button>
        )}
      </div>
      {state.items.length === 0 && <p className="muted" style={{ padding: 10 }}>You are all caught up.</p>}
      {state.items.map((n) => (
        <button type="button" key={n._id} onClick={() => open(n)}>
          <span>
            <strong>{n.isRead ? "" : "• "}{n.title}</strong>
            <br />
            <span className="muted">{n.message}</span>
            <br />
            <small className="muted">{dateTime(n.createdAt)}</small>
          </span>
        </button>
      ))}
      <Link to={`${baseFor(role)}/notifications`}>View all notifications</Link>
    </Dropdown>
  );
}

export default function AppLayout() {
  const { user, features, logout } = useAuth();
  const [menu, setMenu] = useState(false);
  const { pathname } = useLocation();
  const base = baseFor(user.role);
  const items = navFor(user.role, features);

  useEffect(() => {
    setMenu(false);
    window.scrollTo?.(0, 0);
  }, [pathname]);

  const section = pathname.slice(base.length + 1).split("/");
  const current = items.find((i) => i.path === section[0]);
  const title = current?.label || (pathname.includes("raise-complaint") ? "Raise Complaint" : "Dashboard");

  useEffect(() => {
    document.title = `${title} · SV Prime`;
  }, [title]);

  return (
    <div className="shell">
      <aside className={`sidebar ${menu ? "open" : ""}`}>
        <div className="brand">
          <img src="/favicon.svg" alt="" />
          <span>SV Prime<small>Apartment Portal</small></span>
        </div>
        <nav aria-label="Main">
          {items.map(({ path, label, icon: Icon }) => (
            <NavLink key={path} to={path ? `${base}/${path}` : base} end={!path}>
              <Icon size={18} aria-hidden="true" /> {label}
            </NavLink>
          ))}
          <button type="button" onClick={logout}>
            <LogOut size={18} aria-hidden="true" /> Logout
          </button>
        </nav>
      </aside>
      {menu && <button type="button" className="backdrop" aria-label="Close menu" onClick={() => setMenu(false)} />}

      <div className="main">
        <header className="topbar">
          <button type="button" className="icon-btn menu-btn" onClick={() => setMenu(true)} aria-label="Open menu">
            <Menu size={20} />
          </button>
          <div className="crumbs" aria-label="Breadcrumb">
            <Link to={base}>{user.role.charAt(0).toUpperCase() + user.role.slice(1)}</Link>
            <span>/</span>
            {section.length > 1 && (
              <>
                <Link to={`${base}/${section[0]}`}>{title}</Link>
                <span>/</span>
              </>
            )}
            <span>{section.length > 1 ? "Details" : title}</span>
          </div>
          <div className="spacer" />
          <NotificationBell role={user.role} />
          <Dropdown
            narrow
            trigger={({ open, toggle }) => (
              <button type="button" className="profile-trigger" onClick={toggle} aria-expanded={open} aria-label="Account menu">
                <span className="avatar">{user.name.charAt(0).toUpperCase()}</span>
                <span><strong>{user.name}</strong><small>{user.role}</small></span>
              </button>
            )}
          >
            <Link to={`${base}/profile`}><UserCircle size={16} /> My profile</Link>
            <button type="button" onClick={logout}><LogOut size={16} /> Sign out</button>
          </Dropdown>
        </header>
        <main className="content">
          <ErrorBoundary key={pathname}>
            <Outlet />
          </ErrorBoundary>
        </main>
        <nav className="tabbar" aria-label="Quick">
          {tabsFor(user.role, features).map(({ path, short, icon: Icon }) => (
            <NavLink key={path} to={path ? `${base}/${path}` : base} end={!path}>
              <Icon size={20} aria-hidden="true" />
              <span>{short}</span>
            </NavLink>
          ))}
          <button type="button" onClick={() => setMenu(true)}>
            <Menu size={20} aria-hidden="true" />
            <span>More</span>
          </button>
        </nav>
      </div>
    </div>
  );
}
