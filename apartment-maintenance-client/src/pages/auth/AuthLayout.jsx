import { forwardRef, useState } from "react";
import { BellRing, Eye, EyeOff, ShieldCheck, Wrench } from "lucide-react";

const Building = () => (
  <svg className="building" viewBox="0 0 440 240" role="img" aria-label="Illustration of the SV Prime apartment blocks">
    <rect x="0" y="228" width="440" height="4" fill="#334155" />
    <rect x="40" y="60" width="120" height="168" rx="6" fill="#1e293b" />
    <rect x="170" y="20" width="120" height="208" rx="6" fill="#2563eb" />
    <rect x="300" y="90" width="100" height="138" rx="6" fill="#1e293b" />
    {[0, 1, 2, 3, 4].map((row) =>
      [0, 1, 2].map((col) => (
        <g key={`${row}-${col}`}>
          {row < 4 && <rect x={58 + col * 32} y={78 + row * 34} width="20" height="20" rx="3" fill={(row + col) % 3 ? "#475569" : "#fde68a"} />}
          <rect x={188 + col * 32} y={40 + row * 34} width="20" height="20" rx="3" fill={(row * col) % 2 ? "#fde68a" : "#bfdbfe"} />
          {row < 3 && <rect x={312 + col * 28} y={108 + row * 34} width="18" height="20" rx="3" fill={(row + col) % 2 ? "#475569" : "#fde68a"} />}
        </g>
      ))
    )}
    <rect x="215" y="200" width="30" height="28" rx="3" fill="#0f172a" />
  </svg>
);

export default function AuthLayout({ title, subtitle, children }) {
  return (
    <div className="auth">
      <aside className="auth-side">
        <div className="brand">
          <img src="/favicon.svg" alt="" />
          <span>SV Prime<small>Apartment Portal</small></span>
        </div>
        <div>
          <h2>Everything about your home, in one place.</h2>
          <p>Maintenance, accounts, complaints and community matters for the members of the apartment.</p>
        </div>
        <Building />
        <ul>
          <li><ShieldCheck size={18} /> Verified accounts and role-based access</li>
          <li><Wrench size={18} /> Track every repair from request to resolution</li>
          <li><BellRing size={18} /> Timely reminders for dues and updates</li>
        </ul>
      </aside>
      <main className="auth-main">
        <div className="auth-box">
          <div>
            <h1>{title}</h1>
            {subtitle && <p className="muted">{subtitle}</p>}
          </div>
          {children}
        </div>
      </main>
    </div>
  );
}

export const PasswordInput = forwardRef(function PasswordInput({ id, label, ...props }, ref) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <span className="password">
        <input ref={ref} id={id} type={visible ? "text" : "password"} required {...props} />
        <button type="button" className="icon-btn" onClick={() => setVisible((v) => !v)} aria-label={visible ? "Hide password" : "Show password"}>
          {visible ? <EyeOff size={17} /> : <Eye size={17} />}
        </button>
      </span>
    </div>
  );
});
