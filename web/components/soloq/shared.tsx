"use client";
import { roleLabel, type TrainingRole } from "@/lib/domain/profiles";
import {
  cloneElement,
  isValidElement,
  useEffect,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { useAssetVersion } from "@/lib/client/assets";
import {
  ArrowDownRight,
  ArrowUpRight,
  ChevronRight,
  LoaderCircle,
  X,
} from "lucide-react";
import type { AppBootstrap, MatchSummary } from "@/lib/domain/types";

export type Section =
  "home" | "plan" | "matches" | "evolution" | "coach" | "data";
export interface ViewProps {
  data: AppBootstrap;
  reload: () => Promise<void>;
  notify: (message: string, error?: boolean) => void;
  navigate: (section: Section) => void;
  openMatch: (id: string) => void;
}
export const number = (n: unknown, digits = 1): string =>
  typeof n === "number" && Number.isFinite(n)
    ? n.toLocaleString("es-ES", {
        maximumFractionDigits: digits,
        minimumFractionDigits: 0,
      })
    : "—";
export const signed = (n: unknown, digits = 0): string =>
  typeof n === "number" ? (n > 0 ? "+" : "") + number(n, digits) : "—";
export const clock = (n: number) =>
  `${Math.floor(n / 60)}:${String(Math.floor(n % 60)).padStart(2, "0")}`;
export const date = (n: number | string) =>
  new Date(n).toLocaleDateString("es-ES", {
    day: "numeric",
    month: "short",
    timeZone: "Europe/Madrid",
  });
export const eligible = (
  matches: MatchSummary[],
  role: TrainingRole = "BOTTOM",
) =>
  matches
    .filter((m) => m.data_quality.eligible_for_coaching && m.role === role)
    .sort((a, b) => b.game_start_timestamp - a.game_start_timestamp);
export const average = (
  matches: MatchSummary[],
  fn: (m: MatchSummary) => unknown,
) => {
  const xs = matches
    .map(fn)
    .filter((n): n is number => typeof n === "number" && Number.isFinite(n));
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
};
export function Champion({ name, size = 40 }: { name: string; size?: number }) {
  const [failed, setFailed] = useState<string | null>(null);
  const version = useAssetVersion();
  const url =
    version && /^[A-Za-z0-9]+$/.test(name)
      ? `https://ddragon.leagueoflegends.com/cdn/${version}/img/champion/${name}.png`
      : null;
  return (
    <span className="champion-avatar" style={{ width: size, height: size }}>
      {!url || failed === url ? (
        <span>{name.slice(0, 2)}</span>
      ) : (
        // Data Dragon already provides compact champion icons; the local app needs no image optimizer.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={url}
          alt={name}
          loading="lazy"
          onError={() => setFailed(url)}
        />
      )}
    </span>
  );
}
export function Badge({
  children,
  tone = "muted",
}: {
  children: ReactNode;
  tone?: "muted" | "mint" | "gold" | "red" | "blue";
}) {
  return <span className={`badge ${tone}`}>{children}</span>;
}
export function Button({
  children,
  variant = "primary",
  className = "",
  loading,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  loading?: boolean;
}) {
  return (
    <button
      {...props}
      disabled={props.disabled || loading}
      className={`btn btn-${variant} ${className}`}
    >
      {loading && <LoaderCircle size={15} className="spin" />}
      {children}
    </button>
  );
}
export function Panel({
  children,
  className = "",
  ...props
}: React.HTMLAttributes<HTMLElement>) {
  return (
    <section className={`panel ${className}`} {...props}>
      {children}
    </section>
  );
}
export function Heading({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="page-heading">
      <div>
        {eyebrow && <span className="eyebrow">{eyebrow}</span>}
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {action && <div className="heading-action">{action}</div>}
    </div>
  );
}
export function PanelTitle({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
}) {
  return (
    <div className="panel-title">
      <div>
        <h2>{title}</h2>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}
export function Empty({
  icon,
  title,
  description,
  action,
}: {
  icon?: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="empty-state">
      {icon && <div className="empty-icon">{icon}</div>}
      <h3>{title}</h3>
      <p>{description}</p>
      {action}
    </div>
  );
}
export function Stat({
  label,
  value,
  suffix,
  note,
  change,
  tone,
}: {
  label: string;
  value: string;
  suffix?: string;
  note?: string;
  change?: string;
  tone?: "mint" | "red";
}) {
  return (
    <div className="stat">
      <span className="stat-label">{label}</span>
      <div className="stat-value">
        {value}
        <small>{suffix}</small>
      </div>
      <div className="stat-note">
        {change && (
          <span className={tone || "mint"}>
            {tone === "red" ? (
              <ArrowDownRight size={12} />
            ) : (
              <ArrowUpRight size={12} />
            )}{" "}
            {change}
          </span>
        )}
        {note && <span>{note}</span>}
      </div>
    </div>
  );
}
export function Progress({ value, label }: { value: number; label?: string }) {
  return (
    <div className="progress-wrap">
      <div className="progress-track">
        <div style={{ width: `${Math.max(0, Math.min(value, 100))}%` }} />
      </div>
      {label && <span>{label}</span>}
    </div>
  );
}
export function Modal({
  title,
  children,
  onClose,
  wide = false,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  wide?: boolean;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  }, [onClose]);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const controls = () =>
      Array.from(
        panel.current?.querySelectorAll<HTMLElement>(
          'button:not(:disabled),input:not(:disabled):not([type=hidden]),select:not(:disabled),textarea:not(:disabled),a[href],[tabindex="0"]',
        ) || [],
      );
    (
      panel.current?.querySelector<HTMLElement>("[autofocus]") ||
      controls()[0] ||
      panel.current
    )?.focus();
    const keys = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        close.current();
      }
      if (event.key === "Tab") {
        const list = controls(),
          first = list[0],
          last = list.at(-1);
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }
    };
    document.addEventListener("keydown", keys, true);
    return () => {
      document.removeEventListener("keydown", keys, true);
      document.body.style.overflow = overflow;
      previous?.focus();
    };
  }, []);
  return createPortal(
    <div className="modal-backdrop" onClick={onClose}>
      <div
        ref={panel}
        tabIndex={-1}
        className={`modal ${wide ? "wide" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-title">
          <h2>{title}</h2>
          <button className="icon-btn" aria-label="Cerrar" onClick={onClose}>
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}
export function Field({
  label,
  children,
  hint,
}: {
  label: string;
  children: ReactNode;
  hint?: string;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      {isValidElement(children) &&
      typeof children.type === "string" &&
      ["input", "select", "textarea"].includes(children.type)
        ? cloneElement(children as ReactElement<{ "aria-label"?: string }>, {
            "aria-label": label,
          })
        : children}
      {hint && <small>{hint}</small>}
    </label>
  );
}
export function MatchRow({
  match,
  onOpen,
  compact = false,
}: {
  match: MatchSummary;
  onOpen: (id: string) => void;
  compact?: boolean;
}) {
  return (
    <button
      className={`match-row ${match.win ? "victory" : "defeat"} ${compact ? "compact" : ""}`}
      onClick={() => onOpen(match.match_id)}
    >
      <div className="match-outcome">
        <span>{match.win ? "Victoria" : "Derrota"}</span>
        <small>{clock(match.game_duration_seconds)}</small>
      </div>
      <Champion name={match.champion} />
      <div className="match-champion">
        <strong>{match.champion}</strong>
        <small>
          {roleLabel(match.role)} <span>·</span>{" "}
          {date(match.game_start_timestamp)}
        </small>
      </div>
      <div className="match-kda">
        <strong>
          {match.kills}
          <i>/</i>
          <em>{match.deaths}</em>
          <i>/</i>
          {match.assists}
        </strong>
        <small>KDA</small>
      </div>
      {!compact && (
        <>
          <div className="match-metric">
            <strong>{number(match.cs_per_min)}</strong>
            <small>CS / min</small>
          </div>
          <div className="match-metric">
            <strong>{number(match.damage_per_min, 0)}</strong>
            <small>Daño / min</small>
          </div>
          <div className="match-versus">
            {match.lane_opponent?.champion && (
              <>
                <span>vs.</span>
                <Champion name={match.lane_opponent.champion} size={28} />
              </>
            )}
          </div>
        </>
      )}
      <div className="match-review">
        {(match.note_count ?? 0) > 0 ? (
          <Badge tone="mint">Revisada</Badge>
        ) : (
          <span className="muted">Por revisar</span>
        )}
      </div>
      <ChevronRight size={16} />
    </button>
  );
}
export const chartTooltip = {
  contentStyle: {
    background: "#14202d",
    border: "1px solid #2c3946",
    borderRadius: 10,
    color: "#eef0f2",
    fontSize: 12,
  },
  labelStyle: { color: "#98a5b4" },
  itemStyle: { color: "#e4eaf0" },
};
export const axisStyle = { fontSize: 11, fill: "#7c8b9c" };
