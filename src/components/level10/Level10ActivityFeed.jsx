import { useMemo, useState } from "react";
import { Activity, ChevronDown, ChevronRight } from "lucide-react";
import { cn } from "@/utils/cn.js";

const ENTITY_META = {
  timer: { label: "Meeting", filter: "meeting", className: "bg-sky-500/15 text-sky-800 dark:text-sky-200" },
  segue: { label: "Segue", filter: "segue", className: "bg-emerald-500/15 text-emerald-800 dark:text-emerald-200" },
  measurable: { label: "Scorecard", filter: "scorecard", className: "bg-orange-500/15 text-orange-800 dark:text-orange-200" },
  measurable_value: { label: "Scorecard", filter: "scorecard", className: "bg-orange-500/15 text-orange-800 dark:text-orange-200" },
  measurable_value_entry: { label: "Scorecard", filter: "scorecard", className: "bg-orange-500/15 text-orange-800 dark:text-orange-200" },
  rock: { label: "Gem", filter: "gem", className: "bg-violet-500/15 text-violet-800 dark:text-violet-200" },
  rock_status: { label: "Gem", filter: "gem", className: "bg-violet-500/15 text-violet-800 dark:text-violet-200" },
  rock_note: { label: "Gem", filter: "gem", className: "bg-violet-500/15 text-violet-800 dark:text-violet-200" },
  rock_subtask: { label: "Gem", filter: "gem", className: "bg-violet-500/15 text-violet-800 dark:text-violet-200" },
  headline: { label: "Headline", filter: "headline", className: "bg-amber-500/15 text-amber-800 dark:text-amber-200" },
  rating: { label: "Conclude", filter: "conclude", className: "bg-rose-500/15 text-rose-800 dark:text-rose-200" },
  issue: { label: "Issue", filter: "issue", className: "bg-destructive/15 text-destructive" },
  todo: { label: "To-Do", filter: "todo", className: "bg-blue-500/15 text-blue-800 dark:text-blue-200" },
  todo_activity: { label: "To-Do", filter: "todo", className: "bg-blue-500/15 text-blue-800 dark:text-blue-200" },
};

const FILTER_ORDER = [
  { id: "all", label: "All" },
  { id: "scorecard", label: "Scorecard" },
  { id: "gem", label: "Gem" },
  { id: "segue", label: "Segue" },
  { id: "headline", label: "Headline" },
  { id: "issue", label: "Issue" },
  { id: "todo", label: "To-Do" },
  { id: "conclude", label: "Conclude" },
  { id: "meeting", label: "Meeting" },
];

function initials(name) {
  const parts = (name || "?").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function relativeTime(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const diffMs = Date.now() - d.getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function dayKey(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Unknown";
  const today = new Date();
  const yday = new Date();
  yday.setDate(today.getDate() - 1);
  const sameDay = (a, b) =>
    a.getFullYear() === b.getFullYear()
    && a.getMonth() === b.getMonth()
    && a.getDate() === b.getDate();
  if (sameDay(d, today)) return "Today";
  if (sameDay(d, yday)) return "Yesterday";
  return d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
}

function entityMeta(type) {
  return ENTITY_META[type] || { label: "Update", filter: "other", className: "bg-muted text-muted-foreground" };
}

function matchesMine(activity, mineNames = []) {
  if (!mineNames.length) return false;
  const actor = String(activity.actor_name || "").trim().toLowerCase();
  const identity = String(activity.actor_identity || "").trim().toLowerCase();
  return mineNames.some((n) => {
    const key = String(n || "").trim().toLowerCase();
    if (!key) return false;
    return actor === key || identity === key || actor.includes(key) || key.includes(actor);
  });
}

/**
 * Product-style activity timeline with type + Mine filters.
 */
export function Level10ActivityFeed({
  activities = [],
  title = "Activity",
  maxHeightClass = "max-h-80",
  collapsible = false,
  defaultOpen = true,
  emptyText = "No activity yet — updates across this meeting will show up here.",
  renderExtra,
  className,
  showFilters = true,
  mineNames = [],
}) {
  const [open, setOpen] = useState(defaultOpen);
  const [typeFilter, setTypeFilter] = useState("all");
  const [mineOnly, setMineOnly] = useState(false);

  const counts = useMemo(() => {
    const map = { all: activities.length };
    for (const a of activities) {
      const key = entityMeta(a.entity_type).filter;
      map[key] = (map[key] || 0) + 1;
    }
    return map;
  }, [activities]);

  const mineCount = useMemo(
    () => (mineNames.length ? activities.filter((a) => matchesMine(a, mineNames)).length : 0),
    [activities, mineNames],
  );

  const visibleFilters = useMemo(
    () => FILTER_ORDER.filter((f) => f.id === "all" || (counts[f.id] || 0) > 0),
    [counts],
  );

  const filtered = useMemo(() => {
    let list = activities;
    if (typeFilter !== "all") {
      list = list.filter((a) => entityMeta(a.entity_type).filter === typeFilter);
    }
    if (mineOnly && mineNames.length) {
      list = list.filter((a) => matchesMine(a, mineNames));
    }
    return list;
  }, [activities, typeFilter, mineOnly, mineNames]);

  const grouped = useMemo(() => {
    const list = [...filtered].sort((a, b) => String(b.created_at || "").localeCompare(String(a.created_at || "")));
    const map = new Map();
    for (const a of list) {
      const key = dayKey(a.created_at);
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(a);
    }
    return Array.from(map.entries());
  }, [filtered]);

  const header = (
    <div className="flex items-center gap-2 min-w-0">
      <Activity className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
      <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground truncate">
        {title}
      </span>
      <span className="ml-auto text-[10px] tabular-nums text-muted-foreground shrink-0">
        {filtered.length}{filtered.length !== activities.length ? ` / ${activities.length}` : ""}
      </span>
    </div>
  );

  const showHeader = collapsible || Boolean(title);

  const filterBar = showFilters && activities.length > 0 ? (
    <div className="flex flex-wrap gap-1 mb-2.5">
      {visibleFilters.map((f) => {
        const active = typeFilter === f.id;
        const count = counts[f.id] || 0;
        return (
          <button
            key={f.id}
            type="button"
            onClick={() => setTypeFilter(f.id)}
            className={cn(
              "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium transition",
              active
                ? "bg-foreground text-background"
                : "bg-muted/70 text-muted-foreground hover:text-foreground hover:bg-muted",
            )}
          >
            {f.label}
            <span className={cn("tabular-nums opacity-70", active && "opacity-90")}>{count}</span>
          </button>
        );
      })}
      {mineNames.length > 0 ? (
        <button
          type="button"
          onClick={() => setMineOnly((v) => !v)}
          className={cn(
            "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium transition",
            mineOnly
              ? "bg-primary text-primary-foreground"
              : "bg-muted/70 text-muted-foreground hover:text-foreground hover:bg-muted",
          )}
        >
          Mine
          <span className="tabular-nums opacity-80">{mineCount}</span>
        </button>
      ) : null}
    </div>
  ) : null;

  return (
    <div className={cn("min-w-0", className)}>
      {showHeader ? (
        collapsible ? (
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="w-full flex items-center gap-2 text-left mb-2.5 px-0.5"
          >
            {open ? (
              <ChevronDown className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
            )}
            <div className="flex-1 min-w-0">{header}</div>
          </button>
        ) : (
          <div className="mb-3">{header}</div>
        )
      ) : null}

      {!collapsible || open ? (
        <>
          {filterBar}
          {activities.length === 0 ? (
            <p className="text-xs text-muted-foreground px-0.5 leading-relaxed">{emptyText}</p>
          ) : filtered.length === 0 ? (
            <p className="text-xs text-muted-foreground px-0.5 leading-relaxed">
              No activity for this filter.
            </p>
          ) : (
            <div className={cn("overflow-y-auto pr-1", maxHeightClass)}>
              {grouped.map(([day, items]) => (
                <div key={day} className="mb-3 last:mb-0">
                  <div className="sticky top-0 z-[1] bg-card/95 backdrop-blur-sm py-1 mb-1.5">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                      {day}
                    </span>
                  </div>
                  <ul className="relative ms-3 border-l border-border/70 space-y-0">
                    {items.map((a) => {
                      const meta = entityMeta(a.entity_type);
                      const name = a.actor_name || "Someone";
                      return (
                        <li key={a.id} className="relative pl-4 py-2">
                          <span className="absolute -left-[5px] top-3.5 h-2.5 w-2.5 rounded-full bg-background border-2 border-primary/60" />
                          <div className="flex gap-2.5 min-w-0">
                            <div
                              className="h-7 w-7 rounded-full bg-muted flex items-center justify-center text-[10px] font-semibold text-muted-foreground shrink-0"
                              title={name}
                            >
                              {initials(name)}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5 mb-0.5">
                                <span className="text-xs font-semibold text-foreground truncate max-w-[9rem]">
                                  {name}
                                </span>
                                <span className={cn("text-[9px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded", meta.className)}>
                                  {meta.label}
                                </span>
                                <span className="text-[10px] text-muted-foreground ml-auto tabular-nums whitespace-nowrap">
                                  {relativeTime(a.created_at)}
                                </span>
                              </div>
                              <p className="text-[12px] leading-snug text-foreground/90 break-words">
                                {a.summary}
                              </p>
                              {renderExtra ? renderExtra(a) : null}
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </>
      ) : null}
    </div>
  );
}
