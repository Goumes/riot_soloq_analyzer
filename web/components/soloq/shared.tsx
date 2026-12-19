"use client";
import { roleLabel, type TrainingRole } from "@/lib/domain/profiles";
import {
  cloneElement,
  isValidElement,
  useRef,
  useState,
  useId,
  type ReactElement,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { riotAssetUrl, useAssetVersion } from "@/lib/client/assets";
import { useDialogFocus } from "@/lib/client/dialog-focus";
import { eligibleMatches } from "@/lib/domain/analytics";
import type { MatchOpenOptions } from "@/lib/domain/navigation";
export type { Section } from "@/lib/domain/navigation";
import type { Section } from "@/lib/domain/navigation";
import {
  ArrowDownRight,
  ArrowUpRight,
  ChevronRight,
  LoaderCircle,
  X,
} from "lucide-react";
import type {
  AppBootstrap,
  MatchSummary,
  RefreshAction,
  RefreshJob,
} from "@/lib/domain/types";
import type { RankEntry } from "@/lib/domain/rank";

export interface ViewProps {
  data: AppBootstrap;
  reload: () => Promise<void>;
  notify: (message: string, error?: boolean) => void;
  navigate: (section: Section) => void;
  openMatch: (id: string, options?: MatchOpenOptions) => void;
  addAccount?: () => void;
  refreshHistory?: () => void;
  historyLoading?: boolean;
  detectorAvailable?: boolean;
  historyAction?: (action: RefreshAction) => void;
  historyJob?: RefreshJob | null;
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
  eligibleMatches(matches)
    .filter((m) => m.role === role)
    .sort((a, b) => b.game_start_timestamp - a.game_start_timestamp);

export function Champion({
  name,
  size = 40,
  patch,
}: {
  name: string;
  size?: number;
  patch?: string;
}) {
  const [failed, setFailed] = useState<string | null>(null);
  const version = useAssetVersion(patch);
  const url =
    version && /^[A-Za-z0-9]+$/.test(name)
      ? riotAssetUrl(`/cdn/${version}/img/champion/${name}.png`)
      : null;
  return (
    <span className="champion-avatar" style={{ width: size, height: size }}>
      {!url || failed === url ? (
        <span>{name.slice(0, 2)}</span>
      ) : (
        // Data Dragon already provides compact champion icons; the local app needs no image optimizer.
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
export function RankEmblem({ tier }: { tier: RankEntry["tier"] }) {
  return (
    <img
      className="rank-emblem"
      src={`/riot/ranks/${tier.toLowerCase()}.webp`}
      alt=""
    />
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
  icon,
}: {
  label: string;
  value: string;
  suffix?: string;
  note?: string;
  change?: string;
  tone?: "mint" | "red";
  icon?: ReactNode;
}) {
  return (
    <div className="stat">
      <span className="stat-label">
        {icon && (
          <span className="stat-icon" aria-hidden="true">
            {icon}
          </span>
        )}
        {label}
      </span>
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
      <div
        className="progress-track"
        role="progressbar"
        aria-label={label || "Partidas del bloque jugadas"}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(Math.max(0, Math.min(value, 100)))}
      >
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
  useDialogFocus(panel, onClose);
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
  const hintId = useId();
  return (
    <label className="field">
      <span>{label}</span>
      {isValidElement(children) &&
      typeof children.type === "string" &&
      ["input", "select", "textarea"].includes(children.type)
        ? cloneElement(
            children as ReactElement<{
              "aria-label"?: string;
              "aria-describedby"?: string;
            }>,
            {
              "aria-label": label,
              ...(hint ? { "aria-describedby": hintId } : {}),
            },
          )
        : children}
      {hint && <small id={hintId}>{hint}</small>}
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
      <Champion name={match.champion} patch={match.patch} />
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
                <Champion
                  name={match.lane_opponent.champion}
                  size={28}
                  patch={match.patch}
                />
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
    background: "#111d2b",
    border: "1px solid #3a4d60",
    borderRadius: 10,
    boxShadow: "0 12px 28px #050c14a8",
    color: "#eef0f2",
    fontSize: 12,
  },
  labelStyle: { color: "#98a5b4" },
  itemStyle: { color: "#e4eaf0" },
};
export const axisStyle = { fontSize: 11, fill: "#a2b3c3" };

export function ChartGradient({ id, color }: { id: string; color: string }) {
  return (
    <defs>
      <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor={color} stopOpacity={0.33} />
        <stop offset="100%" stopColor={color} stopOpacity={0.02} />
      </linearGradient>
    </defs>
  );
}
