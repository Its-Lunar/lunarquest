import { useEffect, useId, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import { useQueryClient } from "@tanstack/react-query";
import { AnimatedNumber, Sparkline } from "@/components/motion";
import { useFocusTrap } from "@/components/useFocusTrap";
import { useOverlay } from "@/components/useOverlay";
import { isTopOverlay } from "@/components/overlay";

/* ---------------------------------------------------------------- */
/* Panel (clean Swiss hairline — zero corner ticks, zero glow)       */
/* ---------------------------------------------------------------- */

export function Panel({
  label,
  title,
  actions,
  children,
  className = "",
  tone,
}: {
  label?: string;
  title?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  tone?: "ok" | "warn" | "danger";
  trail?: boolean;
  marks?: boolean;
}) {
  return (
    <section className={`panel relative overflow-hidden ${className}`}>
      {(label || title || actions) && (
        <header className="flex items-center justify-between gap-4 border-b border-line px-4 py-3">
          <div className="min-w-0">
            {label && <div className="micro-label mb-0.5">{label}</div>}
            {title && <h2 className="truncate text-[13.5px] font-semibold tracking-[-0.01em] text-ink">{title}</h2>}
          </div>
          {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
        </header>
      )}
      {tone && <div className={`h-px w-full ${tone === "ok" ? "bg-ok/40" : tone === "warn" ? "bg-warn/40" : "bg-danger/40"}`} />}
      <div>{children}</div>
    </section>
  );
}


/* ---------------------------------------------------------------- */
/* Status pill                                                       */
/* ---------------------------------------------------------------- */

export type Tone = "ok" | "warn" | "danger" | "muted" | "info" | "live";

const TONE_CLASS: Record<Tone, string> = {
  ok: "text-ink border-line-2 bg-white/[0.04]",
  warn: "text-warn border-warn/35 bg-warn/[0.08]",
  danger: "text-danger border-danger/35 bg-danger/[0.08]",
  muted: "text-mute border-line bg-white/[0.02]",
  info: "text-ink-2 border-line-2 bg-white/[0.04]",
  live: "text-ink border-line-2 bg-white/[0.04]",
};

const TONE_DOT: Record<Tone, string> = {
  ok: "bg-ok",
  warn: "bg-warn",
  danger: "bg-danger",
  muted: "bg-faint",
  info: "bg-ink-2",
  live: "bg-ok",
};

export function Pill({ tone = "muted", children, live = false }: { tone?: Tone; children: ReactNode; live?: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-[3px] font-mono text-[10px] font-medium uppercase tracking-[0.1em] ${TONE_CLASS[tone]}`}
    >
      {live && <i className={`size-[5px] rounded-full ${TONE_DOT[tone]}`} />}
      {children}
    </span>
  );
}

/* ---------------------------------------------------------------- */
/* Buttons (tactile Swiss monochrome — zero glow, zero shimmer)      */
/* ---------------------------------------------------------------- */

const BTN_VARIANTS = {
  primary: "bg-ink text-void hover:bg-white border-transparent",
  ghost: "bg-transparent text-ink-2 hover:text-ink hover:bg-white/[0.06] border-line-2",
  danger: "bg-danger/15 text-danger hover:bg-danger/25 border-danger/35",
  "danger-ghost": "bg-transparent text-danger/85 hover:text-danger hover:bg-danger/10 border-danger/25",
  subtle: "bg-transparent text-mute hover:text-ink border-transparent hover:bg-white/[0.04]",
};

export function Button({
  children,
  onClick,
  variant = "ghost",
  disabled,
  small,
  type = "button",
  className = "",
  title,
}: {
  children: ReactNode;
  onClick?: () => void;
  variant?: keyof typeof BTN_VARIANTS;
  disabled?: boolean;
  small?: boolean;
  type?: "button" | "submit";
  className?: string;
  title?: string;
}) {
  return (
    <button
      type={type}
      title={title}
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex items-center justify-center gap-1.5 rounded-md border font-medium transition-[background-color,border-color,color,transform] duration-150 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 ${
        small ? "px-2.5 py-1 text-[11.5px]" : "px-3.5 py-1.5 text-[12.5px]"
      } ${BTN_VARIANTS[variant]} ${className}`}
    >
      {children}
    </button>
  );
}

/* ---------------------------------------------------------------- */
/* Stat card                                                         */
/* ---------------------------------------------------------------- */

export function Stat({
  label,
  value,
  sub,
  icon,
  format,
  spark,
  sparkColor = "#f5f5f5",
}: {
  label: string;
  value: string | number;
  sub?: string;
  icon?: ReactNode;
  accent?: string;
  format?: (value: number) => string;
  spark?: number[];
  sparkColor?: string;
}) {
  return (
    <div className="panel h-full p-5 transition-colors hover:bg-panel-2">
      <div className="flex items-start justify-between">
        <span className="micro-label">{label}</span>
        {icon && <span className="text-faint">{icon}</span>}
      </div>
      <div className="mt-3 flex items-end justify-between gap-3">
        <div className="font-mono text-[28px] leading-none font-semibold tracking-[-0.025em] text-ink tabular-nums">
          {typeof value === "number" ? <AnimatedNumber value={value} format={format} /> : value}
        </div>
        {spark && spark.length > 1 && (
          <Sparkline data={spark} color={sparkColor} height={28} className="w-[104px] shrink-0 opacity-85" />
        )}
      </div>
      {sub && <div className="mt-2 text-xs text-mute">{sub}</div>}
    </div>
  );
}


/* ---------------------------------------------------------------- */
/* Segmented control                                                 */
/* ---------------------------------------------------------------- */

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  size = "md",
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  size?: "sm" | "md";
}) {
  const segId = useId();
  return (
    <div className={`inline-flex items-center gap-1 rounded-lg border border-line bg-panel-2/60 p-1`}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          onClick={() => onChange(option.value)}
          className={`relative rounded-[5px] font-medium transition-colors ${size === "sm" ? "px-2.5 py-1 text-[11px]" : "px-3 py-1.5 text-xs"} ${
            value === option.value ? "text-void" : "text-mute hover:text-ink"
          }`}
        >
          {value === option.value && (
            <motion.span
              layoutId={`seg-${segId}`}
              className="absolute inset-0 rounded-[5px] bg-ink"
              transition={{ type: "spring", stiffness: 460, damping: 36 }}
            />
          )}
          <span className="relative z-10">{option.label}</span>
        </button>
      ))}
    </div>
  );
}

/* ---------------------------------------------------------------- */
/* Toggle                                                            */
/* ---------------------------------------------------------------- */

export function Toggle({ checked, onChange, disabled }: { checked: boolean; onChange: (value: boolean) => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative h-[22px] w-10 shrink-0 rounded-full border transition-colors disabled:opacity-40 ${
        checked ? "border-ink bg-ink" : "border-line-2 bg-white/[0.06]"
      }`}
    >
      <motion.span
        layout
        transition={{ type: "spring", stiffness: 520, damping: 36 }}
        className={`absolute top-1/2 size-[16px] -translate-y-1/2 rounded-full ${checked ? "right-[2px] bg-void" : "left-[2px] bg-mute"}`}
      />
    </button>
  );
}

/* ---------------------------------------------------------------- */
/* Modal + Confirm                                                   */
/* ---------------------------------------------------------------- */

export function Modal({
  open,
  onClose,
  title,
  children,
  width = "max-w-lg",
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  children: ReactNode;
  width?: string;
}) {
  const dialogRef = useRef<HTMLDivElement>(null);
  useOverlay("confirm", open);
  useFocusTrap(dialogRef, open, "confirm");

  useEffect(() => {
    if (!open) return;
    const handler = (event: KeyboardEvent) => {
      if (event.key === "Escape" && isTopOverlay("confirm")) onClose();
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [open, onClose]);

  const content = (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-6 backdrop-blur-sm"
          onClick={onClose}
        >
          <motion.div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-label={typeof title === "string" ? title : "Dialog"}
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 4 }}
            transition={{ type: "spring", bounce: 0.2, duration: 0.35 }}
            onClick={(event) => event.stopPropagation()}
            className={`panel w-full ${width} shadow-2xl shadow-black/60`}
          >
            <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
              <div className="text-sm font-semibold">{title}</div>
              <button type="button" onClick={onClose} className="rounded p-1 text-mute transition-colors hover:bg-white/5 hover:text-ink" aria-label="Close">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="m5 5 14 14M19 5 5 19" /></svg>
              </button>
            </div>
            <div className="max-h-[70vh] overflow-y-auto p-5">{children}</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  if (typeof document === "undefined") return content;
  return createPortal(content, document.body);
}

export interface ConfirmSpec {
  title: string;
  body: string;
  actionLabel: string;
  danger?: boolean;
  run: () => void | Promise<void>;
}

export function useConfirm() {
  const queryClient = useQueryClient();
  return queryClient;
}

/* ---------------------------------------------------------------- */
/* Empty state                                                       */
/* ---------------------------------------------------------------- */

export function Empty({ icon, title, text }: { icon?: ReactNode; title: string; text?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-14 text-center">
      {icon && <div className="mb-1 text-faint">{icon}</div>}
      <div className="text-sm font-medium text-ink-2">{title}</div>
      {text && <div className="max-w-sm text-xs text-mute">{text}</div>}
    </div>
  );
}

/* ---------------------------------------------------------------- */
/* Toasts                                                            */
/* ---------------------------------------------------------------- */

export interface ToastItem {
  id: number;
  message: string;
  tone: Tone;
}

export function ToastStack({ toasts }: { toasts: ToastItem[] }) {
  return (
    <div role="status" aria-live="polite" className="pointer-events-none fixed bottom-5 right-5 z-[60] flex flex-col items-end gap-2">
      <AnimatePresence>
        {toasts.map((toast) => (
          <motion.div
            key={toast.id}
            initial={{ opacity: 0, y: 10, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.97 }}
            transition={{ type: "spring", bounce: 0.25, duration: 0.35 }}
            className="pointer-events-auto flex items-center gap-2.5 rounded-xl border border-line-2 bg-panel-2/95 px-4 py-2.5 text-[13px] shadow-xl shadow-black/50 backdrop-blur"
          >
            <i className={`size-2 rounded-full ${TONE_DOT[toast.tone]}`} />
            {toast.message}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
