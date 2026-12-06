import { forwardRef, useCallback, useEffect, useState } from "react";
import { CircleAlert, CircleCheck, Info, X } from "lucide-react";
import { ToastContext } from "../../../Context/Owner/ToastContext.js";
import { cx, dayLabel, egp } from "../../../utils/ownerUtils.js";

const focusRing =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/40";

/** Image with a grey fallback when the file is missing (so the layout never breaks). */
export function Img({ src, alt = "", className, fallback }) {
  const [failure, setFailure] = useState({ src, failed: false });
  const failed = failure.src === src && failure.failed;
  if (!src || failed)
    return (
      fallback ?? (
        <div
          role="img"
          aria-label={alt}
          className={cx("bg-[#e4e4e7]", className)}
        />
      )
    );
  return (
    <img
      src={src}
      alt={alt}
      onError={() => setFailure({ src, failed: true })}
      className={className}
    />
  );
}

export function Button({ variant = "secondary", className, children, ...p }) {
  const tone =
    variant === "primary"
      ? "bg-[#2563EB] text-white hover:bg-[#1d4fd8]"
      : "bg-white text-[#17243B] border border-[#E2E8F0] hover:bg-[#F5F7FB]";
  return (
    <button
      type="button"
      className={cx(
        "inline-flex min-h-[46px] items-center justify-center gap-[8px] whitespace-nowrap rounded-[10px] px-[18px] py-[12px] text-[14px] font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-50",
        focusRing,
        tone,
        className,
      )}
      {...p}
    >
      {children}
    </button>
  );
}

const badgeTones = {
  blue: "bg-[#EFF6FF] text-[#2563EB]",
  gray: "bg-[#F5F7FB] text-[#64748B]",
  green: "bg-[#F0FDF4] text-[#15803D]",
  red: "bg-[#fdecee] text-[#C0353F]",
};
export function Badge({
  tone = "blue",
  as: Tag = "span",
  className,
  children,
  ...p
}) {
  return (
    <Tag
      className={cx(
        "inline-flex items-start whitespace-nowrap rounded-full px-[10px] py-[5px] text-[12px] font-bold",
        focusRing,
        badgeTones[tone],
        className,
      )}
      {...p}
    >
      {children}
    </Tag>
  );
}

export function Card({ className, children, as: Tag = "section", ...p }) {
  return (
    <Tag
      className={cx(
        "flex flex-col items-start gap-[20px] rounded-[16px] border border-[#E2E8F0] bg-white p-4 sm:p-[24px]",
        className,
      )}
      {...p}
    >
      {children}
    </Tag>
  );
}

export function CardTitle({ children, action, onAction }) {
  return (
    <p className="w-full text-[18px] font-bold text-[#17243B]">
      {children}
      {action && (
        <button
          type="button"
          onClick={onAction}
          className={cx(
            "ml-[12px] text-[13px] font-bold text-[#2563EB] hover:underline",
            focusRing,
          )}
        >
          {action}
        </button>
      )}
    </p>
  );
}

export const Muted = ({ children, className }) => (
  <p className={cx("w-full text-[14px] text-[#64748B]", className)}>
    {children}
  </p>
);

export function PageHeading({ title, subtitle, action }) {
  return (
    <div className="flex w-full flex-col gap-[16px] sm:flex-row sm:items-start">
      <div className="flex min-w-0 flex-1 flex-col gap-[6px]">
        <h1 className="text-[24px] font-bold leading-[normal] text-[#17243B] sm:text-[30px]">
          {title}
        </h1>
        {subtitle && <p className="text-[14px] text-[#64748B]">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export function Metric({ value, label, sub }) {
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-[12px] rounded-[16px] border border-[#E2E8F0] bg-white p-4 sm:p-[20px]">
      <p className="break-words text-[22px] font-bold text-[#17243B] sm:text-[26px] lg:text-[30px]">
        {value}
      </p>
      <div className="text-[12px] text-[#64748B]">
        <p>{label}</p>
        <p>{sub}</p>
      </div>
    </div>
  );
}

export function Notice({ tone = "blue", title, children }) {
  return (
    <div
      className={cx(
        "w-full rounded-[10px] p-[18px] text-[13px] text-[#17243B]",
        tone === "green" ? "bg-[#F0FDF4]" : "bg-[#EFF6FF]",
      )}
    >
      <p
        className={cx(
          "mb-[16px] font-bold",
          tone === "green" ? "text-[#15803D]" : "text-[#2563EB]",
        )}
      >
        {title}
      </p>
      <p>{children}</p>
    </div>
  );
}

/** Earnings per day as simple bars. daily: { "2026-12-01": 1200, ... } */
export function RevenueChart({ daily = {} }) {
  const days = Object.entries(daily);
  const max = Math.max(1, ...days.map(([, amount]) => amount));
  return (
    <div
      role="img"
      aria-label="Earnings per day"
      className="flex h-[120px] w-full items-end gap-[4px] rounded-[12px] bg-[#F5F7FB] p-[8px]"
    >
      {days.map(([day, amount]) => (
        <div
          key={day}
          title={`${dayLabel(day)} · ${egp(amount)}`}
          className={cx(
            "min-w-[3px] flex-1 rounded-t-[4px]",
            amount ? "bg-[#2563EB]" : "bg-[#E2E8F0]",
          )}
          style={{ height: `${Math.max(4, (amount / max) * 100)}%` }}
        />
      ))}
    </div>
  );
}

// ── Form fields (white bordered box, small label on top, value below) ────────
export function Field({
  label,
  error,
  children,
  className,
  as: Tag = "label",
}) {
  return (
    <Tag
      className={cx(
        "flex min-h-[68px] flex-col items-start gap-[6px] rounded-[10px] border bg-white p-[12px] focus-within:border-[#2563EB] focus-within:ring-2 focus-within:ring-[#2563EB]/20",
        error ? "border-[#C0353F]" : "border-[#E2E8F0]",
        className,
      )}
    >
      <span className="w-full text-[12px] text-[#64748B]">{label}</span>
      {children}
      {error && (
        <span role="alert" className="w-full text-[11px] text-[#C0353F]">
          {error}
        </span>
      )}
    </Tag>
  );
}

const inputCls =
  "w-full bg-transparent text-[14px] text-[#17243B] outline-none placeholder:text-[#17243B]";
export const TextInput = forwardRef(function TextInput(
  { className, ...p },
  ref,
) {
  return <input ref={ref} className={cx(inputCls, className)} {...p} />;
});
export function TextArea({ className, ...p }) {
  return (
    <textarea
      rows={2}
      className={cx(inputCls, "resize-none", className)}
      {...p}
    />
  );
}

export function SelectValue({
  value,
  onChange,
  options,
  suffix = " ↓",
  className = "w-full text-[14px] text-[#17243B]",
  ...p
}) {
  const opts = options.map((o) =>
    typeof o === "string" ? { value: o, label: o } : o,
  );
  const current = opts.find((o) => o.value === value);
  return (
    <span className={cx("relative block", className)}>
      {current?.label ?? value}
      {suffix}
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
        {...p}
      >
        {opts.map((o) => (
          <option key={o.value} value={o.value} disabled={o.disabled}>
            {o.label}
          </option>
        ))}
      </select>
    </span>
  );
}

export function DataTable({ columns, rows, empty = "Nothing to show yet." }) {
  return (
    <div className="flex w-full flex-col">
      <p className="whitespace-pre-wrap text-[11px] font-bold text-[#64748B]">
        {columns.join("     /     ")}
      </p>
      {rows.length === 0 && (
        <p className="border-b border-[#E2E8F0] px-[12px] py-[16px] text-[13px] text-[#64748B]">
          {empty}
        </p>
      )}
      {rows.map((r) => (
        <div
          key={r.key}
          className="whitespace-pre-wrap border-b border-[#E2E8F0] px-[12px] py-[16px] text-[13px] text-[#17243B]"
        >
          <p>{r.title}</p>
          <p>
            {r.parts.map((part, i) => (
              <span key={i}>
                {i > 0 && "   ·   "}
                {part}
              </span>
            ))}
            {r.parts.length > 0 && r.actions?.length > 0 && "   ·   "}
            {r.actions?.map((a, i) => (
              <span key={a.label}>
                {i > 0 && " / "}
                <button
                  type="button"
                  onClick={a.onClick}
                  className={cx("hover:underline", focusRing)}
                >
                  {a.label}
                </button>
              </span>
            ))}
          </p>
        </div>
      ))}
    </div>
  );
}

export function Modal({ title, onClose, children, footer }) {
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="flex max-h-full w-full max-w-[460px] flex-col gap-[20px] overflow-y-auto rounded-[16px] border border-[#E2E8F0] bg-white p-[24px] shadow-xl"
      >
        <p className="text-[18px] font-bold text-[#17243B]">{title}</p>
        {children}
        {footer && (
          <div className="flex flex-wrap justify-end gap-[12px]">{footer}</div>
        )}
      </div>
    </div>
  );
}

const TOAST_TYPES = {
  success: {
    Icon: CircleCheck,
    box: "border-[#BBF7D0] bg-[#F0FDF4] text-[#166534]",
    icon: "text-[#16A34A]",
  },
  error: {
    Icon: CircleAlert,
    box: "border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]",
    icon: "text-[#DC2626]",
  },
  info: {
    Icon: Info,
    box: "border-[#BFDBFE] bg-[#EFF6FF] text-[#1E3A8A]",
    icon: "text-[#2563EB]",
  },
};

export function ToastProvider({ children }) {
  const [toast, setToast] = useState(null);
  const show = useCallback(
    (message, type = "success") => setToast({ message, type, id: Date.now() }),
    [],
  );
  useEffect(() => {
    if (!toast) return undefined;
    // errors stay a little longer so there is time to read them
    const t = setTimeout(
      () => setToast(null),
      toast.type === "error" ? 5000 : 3200,
    );
    return () => clearTimeout(t);
  }, [toast]);

  const style = toast ? (TOAST_TYPES[toast.type] ?? TOAST_TYPES.success) : null;
  return (
    <ToastContext.Provider value={show}>
      {children}
      {toast && (
        <div
          key={toast.id}
          role={toast.type === "error" ? "alert" : "status"}
          className={cx(
            "fixed bottom-[24px] left-1/2 z-[60] flex w-[min(420px,calc(100vw-32px))] -translate-x-1/2 items-start gap-[10px] rounded-[12px] border px-[16px] py-[12px] text-[14px] font-semibold shadow-[0_10px_30px_rgba(23,36,59,0.15)]",
            style.box,
          )}
        >
          <style.Icon
            size={20}
            strokeWidth={2}
            className={cx("mt-[1px] shrink-0", style.icon)}
            aria-hidden="true"
          />
          <span className="min-w-0 flex-1 break-words">{toast.message}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Dismiss message"
            className={cx(
              "shrink-0 rounded opacity-60 transition-opacity hover:opacity-100",
              focusRing,
            )}
          >
            <X size={16} />
          </button>
        </div>
      )}
    </ToastContext.Provider>
  );
}

export function PageStatus({ error, onRetry }) {
  if (!error) return <p className="text-[14px] text-[#64748B]">Loading…</p>;
  return (
    <div className="flex flex-col items-start gap-[12px]">
      <p role="alert" className="text-[14px] text-[#C0353F]">
        {error.message}
      </p>
      {onRetry && <Button onClick={onRetry}>Try again</Button>}
    </div>
  );
}
