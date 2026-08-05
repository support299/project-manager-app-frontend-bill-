import { cn } from "@/utils/cn.js";

/** Soft surface — shadow + space, not stacked borders */
export const l10Card =
  "rounded-xl bg-card shadow-[0_1px_2px_rgba(15,23,42,0.04),0_4px_16px_rgba(15,23,42,0.04)] ring-1 ring-black/[0.04] dark:ring-white/[0.08]";

export const l10Surface = "rounded-xl bg-muted/25";

export const l10Inset =
  "rounded-xl bg-background/60 ring-1 ring-black/[0.03] dark:ring-white/[0.06]";

export const l10RowHover =
  "transition-colors hover:bg-muted/40";

export const l10PrimaryBtn = "h-11 rounded-xl px-5 text-sm font-semibold shadow-sm transition hover:shadow-md";

export function PanelHeader({ icon: Icon, title, description, action, className }) {
  return (
    <div className={cn("mb-5 flex items-start justify-between gap-4", className)}>
      <div className="min-w-0 space-y-1">
        <h2 className="flex items-center gap-2 text-[1.375rem] font-bold tracking-tight text-foreground">
          {Icon ? <Icon className="h-5 w-5 shrink-0 text-muted-foreground/80" strokeWidth={1.75} /> : null}
          {title}
        </h2>
        {description ? (
          <p className="text-sm text-muted-foreground leading-relaxed max-w-2xl pl-0 sm:pl-7">{description}</p>
        ) : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

export function EmptyState({ icon: Icon, title, description, action }) {
  return (
    <div className={cn(l10Inset, "px-6 py-10 text-center")}>
      {Icon ? (
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
          <Icon className="h-6 w-6" strokeWidth={1.5} />
        </div>
      ) : null}
      <div className="text-base font-semibold text-foreground">{title}</div>
      {description ? (
        <p className="mt-1.5 mx-auto max-w-sm text-sm text-muted-foreground leading-relaxed">{description}</p>
      ) : null}
      {action ? <div className="mt-4 flex justify-center">{action}</div> : null}
    </div>
  );
}

export function SectionLabel({ children, className }) {
  return (
    <div className={cn("text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-3", className)}>
      {children}
    </div>
  );
}

function avatarInitials(name) {
  const parts = String(name || "?").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

const AVATAR_TONES = [
  "bg-sky-500/15 text-sky-800 dark:text-sky-200",
  "bg-violet-500/15 text-violet-800 dark:text-violet-200",
  "bg-amber-500/15 text-amber-900 dark:text-amber-200",
  "bg-emerald-500/15 text-emerald-800 dark:text-emerald-200",
  "bg-rose-500/15 text-rose-800 dark:text-rose-200",
  "bg-orange-500/15 text-orange-900 dark:text-orange-200",
];

function toneForName(name) {
  const s = String(name || "");
  let hash = 0;
  for (let i = 0; i < s.length; i += 1) hash = (hash + s.charCodeAt(i) * (i + 1)) % 997;
  return AVATAR_TONES[hash % AVATAR_TONES.length];
}

/** Colored initials avatar for owners / people. */
export function OwnerAvatar({ name, size = "sm", className }) {
  const label = (name || "").trim() || "Unassigned";
  const dim = size === "md" ? "h-8 w-8 text-[11px]" : "h-6 w-6 text-[9px]";
  return (
    <span
      title={label}
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full font-semibold",
        dim,
        name ? toneForName(name) : "bg-muted text-muted-foreground",
        className,
      )}
    >
      {name ? avatarInitials(name) : "?"}
    </span>
  );
}

export function ownerMatchesMine(ownerName, mineNames = []) {
  const o = String(ownerName || "").trim().toLowerCase();
  if (!o || !mineNames.length) return false;
  return mineNames.some((n) => {
    const key = String(n || "").trim().toLowerCase();
    if (!key) return false;
    return o === key || o.includes(key) || key.includes(o);
  });
}

/** All / Mine / Unassigned chips for owner-scoped lists. */
export function OwnerMineFilter({
  value = "all",
  onChange,
  counts = {},
  className,
}) {
  const opts = [
    { id: "all", label: "All", count: counts.all },
    { id: "mine", label: "Mine", count: counts.mine },
    { id: "unassigned", label: "Unassigned", count: counts.unassigned },
  ];
  return (
    <div className={cn("inline-flex rounded-lg bg-muted/50 p-0.5", className)}>
      {opts.map((opt) => (
        <button
          key={opt.id}
          type="button"
          onClick={() => onChange?.(opt.id)}
          className={cn(
            "px-2.5 py-1.5 text-xs font-medium rounded-md transition inline-flex items-center gap-1",
            value === opt.id
              ? "bg-primary text-primary-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          {opt.label}
          {opt.count != null ? (
            <span className="tabular-nums opacity-80 text-[10px]">{opt.count}</span>
          ) : null}
        </button>
      ))}
    </div>
  );
}
