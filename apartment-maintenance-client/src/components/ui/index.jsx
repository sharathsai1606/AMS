import { cloneElement, createContext, useCallback, useContext, useEffect, useId, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, ChevronLeft, ChevronRight, Inbox, Search, X } from "lucide-react";
import { errorMessage } from "../../api/axios";

export function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="page-header">
      <div>
        <h1>{title}</h1>
        {subtitle && <p className="muted">{subtitle}</p>}
      </div>
      {actions && <div className="actions">{actions}</div>}
    </div>
  );
}

export function Card({ title, actions, children, className = "" }) {
  return (
    <section className={`card ${className}`}>
      {(title || actions) && (
        <header className="card-header">
          <h2>{title}</h2>
          {actions && <div className="actions">{actions}</div>}
        </header>
      )}
      {children}
    </section>
  );
}

export function StatCard({ label, value, hint, icon: Icon, tone = "blue", to }) {
  const body = (
    <>
      {Icon && (
        <span className={`stat-icon tone-${tone}`}>
          <Icon size={20} aria-hidden="true" />
        </span>
      )}
      <span className="stat-label">{label}</span>
      <strong className="stat-value">{value ?? "—"}</strong>
      {hint && <span className="stat-hint">{hint}</span>}
    </>
  );
  return to ? <Link to={to} className="stat">{body}</Link> : <div className="stat">{body}</div>;
}

const TONES = {
  green: ["Resolved", "Closed", "Paid", "paid", "completed", "Active", "Occupied", "Verified", "Low"],
  amber: ["Part paid", "Pending", "In Review", "Under Review", "Assigned", "Medium", "due", "pending", "created", "Unpaid", "Unverified", "Vacant"],
  red: ["reversed", "Rejected", "failed", "overdue", "Overdue", "High", "Urgent", "Inactive", "Escalated to Admin"],
  blue: ["Waived", "In Progress", "Open", "Submitted"],
};

export function Badge({ value, tone }) {
  const found = tone || Object.keys(TONES).find((t) => TONES[t].includes(value)) || "gray";
  const label = String(value ?? "—");
  return <span className={`badge badge-${found}`}>{label.charAt(0).toUpperCase() + label.slice(1)}</span>;
}

export const Skeleton = ({ rows = 4 }) => (
  <div className="skeleton" role="status" aria-label="Loading">
    {Array.from({ length: rows }, (_, i) => <span key={i} />)}
  </div>
);

export const EmptyState = ({ title = "Nothing here yet", children }) => (
  <div className="empty">
    <Inbox size={28} aria-hidden="true" />
    <strong>{title}</strong>
    {children && <p className="muted">{children}</p>}
  </div>
);

export const ErrorState = ({ message, onRetry }) => (
  <div className="empty error" role="alert">
    <AlertTriangle size={28} aria-hidden="true" />
    <strong>{message}</strong>
    {onRetry && <button type="button" className="btn btn-secondary" onClick={onRetry}>Try again</button>}
  </div>
);

/** Table that turns into stacked cards on narrow screens. */
export function DataTable({ columns, rows, loading, error, onRetry, emptyTitle, emptyText }) {
  if (error) return <ErrorState message={error} onRetry={onRetry} />;
  if (loading && !rows?.length) return <Skeleton />;
  if (!rows?.length) return <EmptyState title={emptyTitle}>{emptyText}</EmptyState>;
  return (
    <div className="table-wrap" aria-busy={loading}>
      <table className="table">
        <thead>
          <tr>{columns.map((c) => <th key={c.header} className={c.align === "right" ? "right" : ""}>{c.header}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={row._id || row.id || index}>
              {columns.map((c) => (
                <td key={c.header} data-label={c.header} className={c.align === "right" ? "right" : ""}>
                  <div>{c.render ? c.render(row, index) : row[c.key] ?? "—"}</div>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Pagination({ page = 1, pages = 1, total, onChange }) {
  if (!total || pages <= 1) return null;
  return (
    <nav className="pagination" aria-label="Pagination">
      <span className="muted">{total} records · page {page} of {pages}</span>
      <button type="button" className="btn btn-secondary btn-sm" disabled={page <= 1} onClick={() => onChange(page - 1)}>
        <ChevronLeft size={16} /> Previous
      </button>
      <button type="button" className="btn btn-secondary btn-sm" disabled={page >= pages} onClick={() => onChange(page + 1)}>
        Next <ChevronRight size={16} />
      </button>
    </nav>
  );
}

export const SearchInput = ({ value, onChange, placeholder = "Search…" }) => (
  <label className="search">
    <Search size={16} aria-hidden="true" />
    <input type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder} />
  </label>
);

export const Select = ({ label, value, onChange, options, all }) => (
  <select value={value} onChange={(e) => onChange(e.target.value)} aria-label={label}>
    {all !== undefined && <option value="">{all}</option>}
    {options.map((o) => {
      const [val, text] = Array.isArray(o) ? o : [o, o];
      return <option key={val} value={val}>{text}</option>;
    })}
  </select>
);

export function Modal({ title, onClose, children, wide }) {
  const titleId = useId();
  const ref = useRef(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    const previous = document.activeElement;
    ref.current.querySelector("input, select, textarea, button")?.focus();
    const onKey = (e) => {
      if (e.key === "Escape") closeRef.current();
      if (e.key !== "Tab") return;
      const items = [...ref.current.querySelectorAll("input, select, textarea, button, a[href]")].filter((el) => !el.disabled);
      const [first, last] = [items[0], items.at(-1)];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      previous?.focus?.();
    };
  }, []);

  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} className={`modal ${wide ? "modal-wide" : ""}`} role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <header className="card-header">
          <h2 id={titleId}>{title}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </header>
        {children}
      </div>
    </div>
  );
}

// The hint sits outside the label so it describes the control without becoming part of its name.
export function Field({ label, hint, children, required }) {
  const hintId = useId();
  return (
    <div className="field">
      <label>
        <span>{label}{required && <em aria-hidden="true"> *</em>}</span>
        {hint ? cloneElement(children, { "aria-describedby": hintId }) : children}
      </label>
      {hint && <small id={hintId} className="muted">{hint}</small>}
    </div>
  );
}

const initialValues = (fields, values) =>
  Object.fromEntries(
    fields.map((f) => [f.name, values[f.name] ?? f.defaultValue ?? (f.type === "checkbox" ? false : "")])
  );

/**
 * Form built from a field list. `onSubmit` receives the values and may throw;
 * the API's message is shown inside the form.
 */
export function Form({ fields, values = {}, onSubmit, submitLabel = "Save", onCancel, columns = 2, resetOnSuccess }) {
  const [data, setData] = useState(() => initialValues(fields, values));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const formRef = useRef(null);
  const set = (name, value) => setData((d) => ({ ...d, [name]: value }));

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      await onSubmit(data);
      if (resetOnSuccess) {
        setData(initialValues(fields, values));
        formRef.current?.reset();
      }
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form ref={formRef} onSubmit={submit} className={`form cols-${columns}`}>
      {fields.map((f) => {
        const common = { name: f.name, required: f.required, disabled: f.disabled };
        const change = (e) => {
          set(f.name, e.target.value);
          f.onChange?.(e.target.value);
        };
        let control;
        if (f.type === "select") {
          control = (
            <select {...common} value={data[f.name]} onChange={change}>
              {f.placeholder !== undefined && <option value="">{f.placeholder}</option>}
              {f.options.map((o) => {
                const [val, text] = Array.isArray(o) ? o : [o, o];
                return <option key={val} value={val}>{text}</option>;
              })}
            </select>
          );
        } else if (f.type === "textarea") {
          control = <textarea {...common} rows={f.rows || 4} maxLength={f.maxLength || 3000} value={data[f.name]} onChange={change} placeholder={f.placeholder} />;
        } else if (f.type === "file") {
          control = <input {...common} type="file" accept={f.accept} multiple={f.multiple} onChange={(e) => set(f.name, f.multiple ? e.target.files : e.target.files[0])} />;
        } else if (f.type === "checkbox") {
          return (
            <label key={f.name} className="check span-all">
              <input type="checkbox" checked={Boolean(data[f.name])} onChange={(e) => set(f.name, e.target.checked)} />
              {f.label}
            </label>
          );
        } else {
          control = <input {...common} type={f.type || "text"} min={f.min} max={f.max} step={f.step} value={data[f.name]} onChange={change} placeholder={f.placeholder} />;
        }
        return (
          <div key={f.name} className={f.full || f.type === "textarea" ? "span-all" : ""}>
            <Field label={f.label} hint={f.hint} required={f.required}>{control}</Field>
          </div>
        );
      })}
      {error && <p className="form-error span-all" role="alert">{error}</p>}
      <div className="actions end span-all">
        {onCancel && <button type="button" className="btn btn-secondary" onClick={onCancel}>Cancel</button>}
        <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? "Please wait…" : submitLabel}</button>
      </div>
    </form>
  );
}

export const FormModal = ({ title, onClose, wide, ...props }) => (
  <Modal title={title} onClose={onClose} wide={wide}>
    <Form {...props} onCancel={onClose} />
  </Modal>
);

const ConfirmContext = createContext(null);
export const useConfirm = () => useContext(ConfirmContext);

export function ConfirmProvider({ children }) {
  const [request, setRequest] = useState(null);
  const confirm = useCallback((options) => new Promise((resolve) => setRequest({ ...options, resolve })), []);
  const answer = (value) => {
    request.resolve(value);
    setRequest(null);
  };
  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {request && (
        <Modal title={request.title} onClose={() => answer(false)}>
          <p>{request.message}</p>
          <div className="actions end">
            <button type="button" className="btn btn-secondary" onClick={() => answer(false)}>Cancel</button>
            <button type="button" className={`btn ${request.danger ? "btn-danger" : "btn-primary"}`} onClick={() => answer(true)}>
              {request.confirmLabel || "Confirm"}
            </button>
          </div>
        </Modal>
      )}
    </ConfirmContext.Provider>
  );
}
