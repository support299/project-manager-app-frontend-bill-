import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Video,
  Bug,
  Gem,
  Star,
  Newspaper,
  Activity,
  Calendar,
  ChevronRight,
  BarChart3,
  Clock,
  Repeat,
  Target,
  AlertTriangle,
  ArrowUpRight,
  MapPin,
} from "lucide-react";
import { useGetLevel10OverviewQuery } from "@/api/level10Api.js";
import { useSession } from "@/hooks/useSession.js";
import { useLocations } from "@/hooks/useLocations.js";
import {
  buildRatingTrendPoints,
  formatScorecardWeekRangeLabel,
  getMeetingOccurrenceForLink,
  getNextUpcomingOccurrence,
  goalOperatorLabel,
  meetingPathForEvent,
  parseOccurrenceDate,
  recurrenceLabel,
  scorecardCellStatus,
} from "@/utils/level10.js";
import { Level10ActivityFeed } from "@/components/level10/Level10ActivityFeed.jsx";
import { Level10NavBar } from "@/components/level10/Level10NavBar.jsx";
import {
  EmptyState,
  OwnerAvatar,
  l10Card,
  l10Inset,
  l10RowHover,
  l10Surface,
} from "@/components/level10/level10Ui.jsx";
import { Button } from "@/components/ui/Button.jsx";
import { cn } from "@/utils/cn.js";

const OCCURRENCE_SCOPED_ACTIVITY = new Set([
  "timer",
  "segue",
  "headline",
  "rating",
  "measurable",
  "measurable_value",
  "measurable_value_entry",
]);

function formatOccurrence(key) {
  if (!key || key === "default") return "—";
  const d = parseOccurrenceDate(key);
  return d
    ? d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })
    : key;
}

function formatWhen(date) {
  if (!date || Number.isNaN(date.getTime())) return "—";
  const now = new Date();
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startThat = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const dayDiff = Math.round((startThat - startToday) / 86400000);
  const time = date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  if (dayDiff === 0) return `Today · ${time}`;
  if (dayDiff === 1) return `Tomorrow · ${time}`;
  if (dayDiff > 1 && dayDiff < 7) {
    return `${date.toLocaleDateString(undefined, { weekday: "short" })} · ${time}`;
  }
  return `${date.toLocaleDateString(undefined, { month: "short", day: "numeric" })} · ${time}`;
}

function dueMeta(dueDate) {
  if (!dueDate) return null;
  const d = new Date(`${dueDate}T12:00:00`);
  if (Number.isNaN(d.getTime())) return null;
  const today = new Date();
  const startToday = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const startDue = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const days = Math.round((startDue - startToday) / 86400000);
  if (days < 0) return { label: `${Math.abs(days)}d overdue`, tone: "danger" };
  if (days === 0) return { label: "Due today", tone: "warn" };
  if (days <= 7) return { label: `${days}d left`, tone: "warn" };
  return {
    label: d.toLocaleDateString(undefined, { month: "short", day: "numeric" }),
    tone: "muted",
  };
}

function activityMeetingPath(ev, activity) {
  if (!ev) return "/level10";
  const isRecurring = ev.recurrence && ev.recurrence !== "none";
  const useStoredOcc = OCCURRENCE_SCOPED_ACTIVITY.has(activity.entity_type) || !isRecurring;
  if (useStoredOcc) {
    return `/level10/${ev.id}${
      activity.occurrence_key ? `?occ=${encodeURIComponent(activity.occurrence_key)}` : ""
    }`;
  }
  return meetingPathForEvent(ev);
}

function StatPulse({ label, value, sub, icon: Icon, accent, href }) {
  const inner = (
    <div
      className={cn(
        l10Card,
        "relative overflow-hidden p-4 transition-transform duration-200 hover:-translate-y-0.5",
        href && "cursor-pointer",
      )}
    >
      <div
        className={cn(
          "pointer-events-none absolute inset-y-0 left-0 w-1",
          accent === "amber" && "bg-amber-500",
          accent === "emerald" && "bg-emerald-500",
          accent === "sky" && "bg-sky-500",
          accent === "primary" && "bg-primary",
          accent === "rose" && "bg-rose-500",
          !accent && "bg-muted-foreground/30",
        )}
      />
      <div className="flex items-start justify-between gap-3 pl-2">
        <div className="min-w-0">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            {label}
          </div>
          <div className="mt-1 text-3xl font-bold tabular-nums tracking-tight text-foreground">
            {value ?? "—"}
          </div>
          {sub ? <div className="mt-1.5 text-xs text-muted-foreground leading-snug">{sub}</div> : null}
        </div>
        {Icon ? (
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-muted/70 text-muted-foreground">
            <Icon className="h-4 w-4" strokeWidth={1.75} />
          </div>
        ) : null}
      </div>
    </div>
  );
  return href ? <Link to={href}>{inner}</Link> : inner;
}

function SectionShell({ title, icon: Icon, description, action, children, className }) {
  return (
    <section className={cn(l10Card, "overflow-hidden", className)}>
      <div className="flex items-start justify-between gap-3 border-b border-border/60 px-5 py-4">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 text-sm font-semibold tracking-tight">
            {Icon ? <Icon className="h-4 w-4 text-muted-foreground" strokeWidth={1.75} /> : null}
            {title}
          </h2>
          {description ? (
            <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>
          ) : null}
        </div>
        {action}
      </div>
      <div className="p-4 sm:p-5">{children}</div>
    </section>
  );
}

function GemHealthBar({ summary }) {
  const parts = [
    { key: "on_track", label: "On track", n: (summary.on_track ?? 0) + (summary.complete ?? 0), className: "bg-emerald-500" },
    { key: "off_track", label: "Off track", n: (summary.off_track ?? 0) + (summary.not_done ?? 0), className: "bg-rose-500" },
    { key: "not_set", label: "Not set", n: summary.not_set ?? 0, className: "bg-muted-foreground/35" },
    { key: "parked", label: "Parked", n: summary.parked ?? 0, className: "bg-amber-400/80" },
  ].filter((p) => p.n > 0);
  const total = parts.reduce((s, p) => s + p.n, 0) || 1;

  if (!parts.length) {
    return <p className="text-sm text-muted-foreground">No gems yet.</p>;
  }

  return (
    <div className="space-y-3">
      <div className="flex h-2.5 overflow-hidden rounded-full bg-muted">
        {parts.map((p) => (
          <div
            key={p.key}
            title={`${p.label}: ${p.n}`}
            className={cn("h-full transition-all duration-500", p.className)}
            style={{ width: `${(p.n / total) * 100}%` }}
          />
        ))}
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1.5">
        {parts.map((p) => (
          <div key={p.key} className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <span className={cn("h-2 w-2 rounded-full", p.className)} />
            <span>{p.label}</span>
            <span className="font-semibold tabular-nums text-foreground">{p.n}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function RatingSparkline({ points }) {
  if (!points?.length) {
    return <div className="flex h-16 items-center text-xs text-muted-foreground">No ratings yet</div>;
  }
  const w = 160;
  const h = 48;
  const pad = 4;
  const vals = points.map((p) => p.avg);
  const min = Math.min(1, ...vals);
  const max = Math.max(10, ...vals);
  const span = max - min || 1;
  const coords = points.map((p, i) => {
    const x = pad + (i / Math.max(points.length - 1, 1)) * (w - pad * 2);
    const y = h - pad - ((p.avg - min) / span) * (h - pad * 2);
    return `${x},${y}`;
  });
  const area = `M${pad},${h - pad} L${coords.join(" L")} L${w - pad},${h - pad} Z`;
  const line = `M${coords.join(" L")}`;

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-14 w-full max-w-[200px]" aria-hidden>
      <path d={area} className="fill-primary/10" />
      <path d={line} fill="none" stroke="currentColor" strokeWidth="2" className="text-primary" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function scorecardPeriodLabel(occurrenceKey, cadence = "weekly") {
  const d = parseOccurrenceDate(occurrenceKey);
  if (!d) return null;
  if (cadence === "monthly") {
    return d.toLocaleDateString(undefined, { month: "short", year: "numeric" });
  }
  // weekly / biweekly — meeting day through +6 days (same as scorecard sheet)
  return `Week ${formatScorecardWeekRangeLabel(d)}`;
}

/** Prefer newest logged period by occurrence date (not edit time). */
function pickLatestScorecardValue(valuesForMeasurable = []) {
  if (!valuesForMeasurable.length) return null;
  const ranked = [...valuesForMeasurable].sort((a, b) => {
    const da = parseOccurrenceDate(a.occurrence_key)?.getTime() ?? 0;
    const db = parseOccurrenceDate(b.occurrence_key)?.getTime() ?? 0;
    if (db !== da) return db - da;
    const ua = a.updated_at ? new Date(a.updated_at).getTime() : 0;
    const ub = b.updated_at ? new Date(b.updated_at).getTime() : 0;
    return ub - ua;
  });
  return ranked.find((v) => v.actual != null) || ranked[0] || null;
}

function ScorecardRow({ measurable, latest, periodLabel, eventTitle, href }) {
  const status = scorecardCellStatus(
    latest?.actual,
    measurable.goal,
    measurable.goal_operator || "gte",
  );
  const statusTone =
    status === "on"
      ? "bg-emerald-500/15 text-emerald-800 dark:text-emerald-200"
      : status === "off"
        ? "bg-rose-500/15 text-rose-800 dark:text-rose-200"
        : "bg-muted text-muted-foreground";

  const body = (
    <div className={cn(l10Inset, l10RowHover, "flex items-center gap-3 px-3 py-2.5")}>
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-medium">{measurable.name}</div>
        <div className="mt-0.5 truncate text-[11px] text-muted-foreground">
          {measurable.owner || "Unassigned"}
          {eventTitle ? ` · ${eventTitle}` : ""}
        </div>
        {periodLabel ? (
          <div className="mt-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground/90">
            {periodLabel}
          </div>
        ) : (
          <div className="mt-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground/70">
            No period logged
          </div>
        )}
      </div>
      <div className="text-right shrink-0">
        <div className="text-sm font-semibold tabular-nums">
          {latest?.actual != null ? latest.actual : "—"}
          {measurable.goal != null ? (
            <span className="ml-1 text-[11px] font-normal text-muted-foreground">
              {goalOperatorLabel(measurable.goal_operator)} {measurable.goal}
            </span>
          ) : null}
        </div>
        <span className={cn("mt-0.5 inline-flex rounded-md px-1.5 py-0.5 text-[10px] font-semibold uppercase", statusTone)}>
          {status === "on" ? "On" : status === "off" ? "Off" : "—"}
        </span>
      </div>
    </div>
  );
  return href ? <Link to={href} className="block">{body}</Link> : body;
}

export function Level10OverviewPage() {
  const session = useSession();
  const { locations, locked, lockedLocationRowId } = useLocations();
  const [selectedLocationRowId, setSelectedLocationRowId] = useState(null);

  useEffect(() => {
    if (locked && lockedLocationRowId) {
      setSelectedLocationRowId(lockedLocationRowId);
    } else if (!selectedLocationRowId && locations.length > 0) {
      setSelectedLocationRowId(locations[0].id);
    }
  }, [locked, lockedLocationRowId, locations, selectedLocationRowId]);

  const currentLoc = locations.find((l) => l.id === selectedLocationRowId);
  const locId = session.ghlLocationId || currentLoc?.location_id || null;
  const skip = !session.loaded || (session.locationLocked && !locId);

  const { data: overview, isLoading } = useGetLevel10OverviewQuery(
    { location_id: locId },
    { skip: skip || !locId },
  );

  const rocksSummary = overview?.rocks_summary ?? {};
  const onTrack = (rocksSummary.on_track ?? 0) + (rocksSummary.complete ?? 0);
  const offTrack = (rocksSummary.off_track ?? 0) + (rocksSummary.not_done ?? 0);
  const parked = rocksSummary.parked ?? 0;
  const gemActive =
    onTrack + offTrack + (rocksSummary.not_set ?? 0) + (rocksSummary.cancelled ?? 0);
  const onTrackPct = gemActive > 0 ? Math.round((onTrack / gemActive) * 100) : null;

  const eventsById = useMemo(() => {
    const map = new Map();
    for (const e of overview?.events ?? []) map.set(e.id, e);
    return map;
  }, [overview?.events]);

  const upcomingMeetings = useMemo(() => {
    const now = new Date();
    return (overview?.events ?? [])
      .map((ev) => {
        const next = getNextUpcomingOccurrence(ev, now);
        return { ev, next, path: meetingPathForEvent(ev, now) };
      })
      .filter((x) => x.next?.date)
      .sort((a, b) => a.next.date - b.next.date)
      .slice(0, 6);
  }, [overview?.events]);

  const nextMeeting = upcomingMeetings[0] ?? null;

  const ratingPoints = useMemo(
    () => buildRatingTrendPoints(overview?.recent_ratings ?? []).slice(-8),
    [overview?.recent_ratings],
  );

  const scorecardRows = useMemo(() => {
    const values = overview?.measurable_values ?? [];
    const byMeasurable = new Map();
    for (const v of values) {
      const list = byMeasurable.get(v.measurable_id) || [];
      list.push(v);
      byMeasurable.set(v.measurable_id, list);
    }

    const rows = (overview?.measurables ?? []).map((m) => {
      const latest = pickLatestScorecardValue(byMeasurable.get(m.id) || []);
      const ev = eventsById.get(m.event_id);
      const periodLabel = latest
        ? scorecardPeriodLabel(latest.occurrence_key, m.cadence)
        : null;
      const occ = latest?.occurrence_key
        ? latest.occurrence_key
        : getMeetingOccurrenceForLink(ev)?.occurrenceKey;
      const href = ev
        ? `/level10/${ev.id}${occ ? `?occ=${encodeURIComponent(occ)}` : ""}`
        : undefined;
      return { measurable: m, latest, periodLabel, ev, href };
    });

    let on = 0;
    let off = 0;
    const periodKeys = new Set();
    for (const r of rows) {
      const st = scorecardCellStatus(
        r.latest?.actual,
        r.measurable.goal,
        r.measurable.goal_operator || "gte",
      );
      if (st === "on") on += 1;
      if (st === "off") off += 1;
      if (r.periodLabel) periodKeys.add(r.periodLabel);
    }

    const periodSummary =
      periodKeys.size === 1
        ? [...periodKeys][0]
        : periodKeys.size > 1
          ? `${periodKeys.size} periods`
          : null;

    return {
      rows: rows.slice(0, 8),
      on,
      off,
      total: rows.length,
      scored: on + off,
      periodSummary,
    };
  }, [overview?.measurables, overview?.measurable_values, eventsById]);

  const headlineMix = useMemo(() => {
    const list = overview?.recent_headlines ?? [];
    let business = 0;
    let people = 0;
    for (const h of list) {
      if (h.kind === "business") business += 1;
      else people += 1;
    }
    return { business, people, total: list.length };
  }, [overview?.recent_headlines]);

  const issueStages = useMemo(() => {
    const counts = { identify: 0, discuss: 0, solve: 0, none: 0 };
    for (const i of overview?.issues ?? []) {
      const stage = i.ids_stage || "none";
      counts[stage] = (counts[stage] || 0) + 1;
    }
    return counts;
  }, [overview?.issues]);

  const activeGems = overview?.rocks ?? [];
  const openIssues = overview?.issues ?? [];
  const headlines = overview?.recent_headlines ?? [];
  const activities = overview?.activities ?? [];

  return (
    <div className="min-h-screen bg-background">
      <Level10NavBar
        active="overview"
        selectedLocationRowId={selectedLocationRowId}
        onLocationChange={setSelectedLocationRowId}
        actions={
          nextMeeting ? (
            <Link to={nextMeeting.path}>
              <Button size="sm" className="font-semibold shadow-sm">
                <Video className="mr-1.5 h-4 w-4" />
                Open next meeting
              </Button>
            </Link>
          ) : null
        }
      />

      <div className="mx-auto max-w-[1600px] space-y-5 px-4 py-5">
        {isLoading ? (
          <div className="py-16 text-center text-sm text-muted-foreground">Loading overview…</div>
        ) : !locId ? (
          <EmptyState
            icon={MapPin}
            title="Select a location"
            description="Pick a location to see Perfect 10 pulse across meetings."
          />
        ) : (
          <>
            {/* Pulse metrics */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <StatPulse
                label="Open issues"
                value={overview?.open_issues_count ?? 0}
                sub={
                  openIssues.length
                    ? `IDS · ${issueStages.identify} identify · ${issueStages.discuss} discuss · ${issueStages.solve} solve`
                    : "IDS list is clear"
                }
                icon={Bug}
                accent={(overview?.open_issues_count ?? 0) > 0 ? "amber" : "emerald"}
              />
              <StatPulse
                label="Gems on track"
                value={onTrack}
                sub={
                  onTrackPct != null
                    ? `${onTrackPct}% of active${offTrack ? ` · ${offTrack} off track` : ""}${parked ? ` · ${parked} parked` : ""}`
                    : parked > 0
                      ? `${parked} parked`
                      : "No active gems"
                }
                icon={Gem}
                accent={offTrack > 0 ? "rose" : "emerald"}
              />
              <StatPulse
                label="Avg meeting rating"
                value={overview?.recent_ratings_avg != null ? `${overview.recent_ratings_avg}` : "—"}
                sub={
                  overview?.recent_ratings_avg != null
                    ? `out of 10 · ${(overview.recent_ratings ?? []).length} recent ratings`
                    : "Rate meetings at Conclude"
                }
                icon={Star}
                accent="sky"
              />
              <StatPulse
                label="Scorecard pulse"
                value={
                  scorecardRows.scored > 0
                    ? `${scorecardRows.on}/${scorecardRows.scored}`
                    : scorecardRows.total || "—"
                }
                sub={
                  scorecardRows.periodSummary
                    ? scorecardRows.scored > 0
                      ? `${Math.round((scorecardRows.on / scorecardRows.scored) * 100)}% on goal · ${scorecardRows.periodSummary}`
                      : scorecardRows.periodSummary
                    : scorecardRows.total
                      ? `${scorecardRows.total} measurables · awaiting values`
                      : "No scorecard metrics yet"
                }
                icon={Target}
                accent="primary"
              />
            </div>

            {/* Next meeting + gem health + ratings */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              <section className={cn(l10Card, "relative overflow-hidden lg:col-span-5")}>
                <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(255,133,0,0.12),transparent_55%)]" />
                <div className="relative p-5 sm:p-6">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-primary">
                    Up next
                  </div>
                  {nextMeeting ? (
                    <>
                      <h2 className="mt-2 text-2xl font-bold tracking-tight text-foreground">
                        {nextMeeting.ev.title}
                      </h2>
                      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
                        <span className="inline-flex items-center gap-1.5">
                          <Clock className="h-3.5 w-3.5" />
                          {formatWhen(nextMeeting.next.date)}
                        </span>
                        {nextMeeting.ev.recurrence && nextMeeting.ev.recurrence !== "none" ? (
                          <span className="inline-flex items-center gap-1.5">
                            <Repeat className="h-3.5 w-3.5" />
                            {recurrenceLabel(nextMeeting.ev)}
                          </span>
                        ) : null}
                        {nextMeeting.ev.location_type === "online" ? (
                          <span className="inline-flex items-center gap-1.5">
                            <Video className="h-3.5 w-3.5" />
                            Online
                          </span>
                        ) : nextMeeting.ev.location_value ? (
                          <span className="inline-flex items-center gap-1.5">
                            <MapPin className="h-3.5 w-3.5" />
                            {nextMeeting.ev.location_value}
                          </span>
                        ) : null}
                      </div>
                      <div className="mt-5 flex flex-wrap gap-2">
                        <Link to={nextMeeting.path}>
                          <Button className="rounded-xl font-semibold">
                            Enter meeting
                            <ArrowUpRight className="ml-1.5 h-4 w-4" />
                          </Button>
                        </Link>
                        <Link to="/level10">
                          <Button variant="outline" className="rounded-xl">
                            Full calendar
                          </Button>
                        </Link>
                      </div>
                    </>
                  ) : (
                    <div className="mt-3">
                      <h2 className="text-xl font-bold tracking-tight">No upcoming meetings</h2>
                      <p className="mt-1 text-sm text-muted-foreground">
                        Schedule a Perfect 10 on the calendar to start the pulse.
                      </p>
                      <Link to="/level10" className="mt-4 inline-block">
                        <Button className="rounded-xl font-semibold">Open calendar</Button>
                      </Link>
                    </div>
                  )}
                </div>
              </section>

              <SectionShell
                title="Gem health"
                icon={Gem}
                description="Rocks across all active meetings"
                className="lg:col-span-4"
              >
                <GemHealthBar summary={rocksSummary} />
              </SectionShell>

              <SectionShell
                title="Meeting ratings"
                icon={Star}
                description="Conclude scores over recent sessions"
                className="lg:col-span-3"
              >
                <div className="flex items-end justify-between gap-3">
                  <div>
                    <div className="text-3xl font-bold tabular-nums tracking-tight">
                      {overview?.recent_ratings_avg != null ? overview.recent_ratings_avg : "—"}
                      <span className="ml-1 text-sm font-medium text-muted-foreground">/10</span>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {(overview?.recent_ratings ?? []).length} samples
                    </p>
                  </div>
                  <RatingSparkline points={ratingPoints} />
                </div>
              </SectionShell>
            </div>

            {/* Lists */}
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
              <SectionShell
                title="Meetings"
                icon={Video}
                description="Next occurrence for each series"
                action={
                  <Link to="/level10" className="text-xs font-medium text-primary hover:underline">
                    Calendar
                  </Link>
                }
                className="xl:col-span-4"
              >
                {upcomingMeetings.length === 0 ? (
                  <EmptyState icon={Calendar} title="No meetings" description="Create one from the calendar." />
                ) : (
                  <ul className="space-y-1.5">
                    {upcomingMeetings.map(({ ev, next, path }) => (
                      <li key={ev.id}>
                        <Link
                          to={path}
                          className={cn(
                            l10Inset,
                            l10RowHover,
                            "flex items-center gap-3 px-3 py-2.5",
                          )}
                        >
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                            <Video className="h-4 w-4" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-sm font-medium">{ev.title}</div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-muted-foreground">
                              <span>{formatWhen(next.date)}</span>
                              {ev.recurrence && ev.recurrence !== "none" ? (
                                <span className="inline-flex items-center gap-0.5">
                                  <Repeat className="h-3 w-3" />
                                  Recurring
                                </span>
                              ) : null}
                            </div>
                          </div>
                          <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </SectionShell>

              <SectionShell
                title="Active gems"
                icon={Gem}
                description="Priorities to review in the next L10"
                className="xl:col-span-4"
              >
                {activeGems.length === 0 ? (
                  <EmptyState icon={Gem} title="No active gems" description="Add rocks inside a meeting." />
                ) : (
                  <ul className="space-y-1.5">
                    {activeGems.slice(0, 8).map((r) => {
                      const ev = eventsById.get(r.event_id);
                      const due = dueMeta(r.due_date);
                      return (
                        <li key={r.id}>
                          <div className={cn(l10Inset, "flex items-start gap-2.5 px-3 py-2.5")}>
                            <OwnerAvatar name={r.owner} />
                            <div className="min-w-0 flex-1">
                              <div className="truncate text-sm font-medium">{r.description}</div>
                              <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-muted-foreground">
                                <span>{r.owner || "Unassigned"}</span>
                                {r.horizon ? <span className="capitalize">{r.horizon}</span> : null}
                                {ev ? <span className="truncate">{ev.title}</span> : null}
                              </div>
                              {due ? (
                                <div
                                  className={cn(
                                    "mt-1 inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide",
                                    due.tone === "danger" && "text-rose-600 dark:text-rose-300",
                                    due.tone === "warn" && "text-amber-700 dark:text-amber-300",
                                    due.tone === "muted" && "text-muted-foreground",
                                  )}
                                >
                                  {due.tone === "danger" ? <AlertTriangle className="h-3 w-3" /> : null}
                                  {due.label}
                                </div>
                              ) : null}
                            </div>
                            {ev ? (
                              <Link
                                to={meetingPathForEvent(ev)}
                                className="shrink-0 text-xs font-medium text-primary hover:underline inline-flex items-center gap-0.5 mt-0.5"
                              >
                                Open
                                <ChevronRight className="h-3 w-3" />
                              </Link>
                            ) : null}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </SectionShell>

              <SectionShell
                title="Scorecard"
                icon={BarChart3}
                description={
                  scorecardRows.periodSummary
                    ? `Most recent logged period · ${scorecardRows.periodSummary}`
                    : "Most recent week logged per measurable"
                }
                className="xl:col-span-4"
              >
                {scorecardRows.rows.length === 0 ? (
                  <EmptyState
                    icon={Target}
                    title="No measurables"
                    description="Track weekly numbers inside meetings."
                  />
                ) : (
                  <ul className="space-y-1.5">
                    {scorecardRows.rows.map(({ measurable, latest, periodLabel, ev, href }) => (
                      <li key={measurable.id}>
                        <ScorecardRow
                          measurable={measurable}
                          latest={latest}
                          periodLabel={periodLabel}
                          eventTitle={ev?.title}
                          href={href}
                        />
                      </li>
                    ))}
                  </ul>
                )}
              </SectionShell>
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <SectionShell
                title="Recent headlines"
                icon={Newspaper}
                description={
                  headlineMix.total
                    ? `${headlineMix.business} business · ${headlineMix.people} people`
                    : "Customer & employee news"
                }
              >
                {headlines.length === 0 ? (
                  <EmptyState icon={Newspaper} title="No headlines" description="Share good news in Segue / Headlines." />
                ) : (
                  <ul className="space-y-2">
                    {headlines.slice(0, 8).map((h) => {
                      const ev = eventsById.get(h.event_id);
                      return (
                        <li key={h.id} className={cn(l10Surface, "px-3 py-2.5")}>
                          <div className="mb-1 flex flex-wrap items-center gap-2">
                            <span
                              className={cn(
                                "rounded-md px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider",
                                h.kind === "business"
                                  ? "bg-sky-500/15 text-sky-800 dark:text-sky-200"
                                  : "bg-muted text-muted-foreground",
                              )}
                            >
                              {h.kind === "business" ? "Business" : "People"}
                            </span>
                            <span className="text-xs text-muted-foreground">
                              {formatOccurrence(h.occurrence_key)}
                            </span>
                            {ev ? (
                              <Link
                                to={`/level10/${ev.id}${
                                  h.occurrence_key
                                    ? `?occ=${encodeURIComponent(h.occurrence_key)}`
                                    : ""
                                }`}
                                className="ml-auto text-xs font-medium text-primary hover:underline"
                              >
                                {ev.title}
                              </Link>
                            ) : null}
                          </div>
                          <p className="text-sm leading-relaxed text-foreground/90">{h.text}</p>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </SectionShell>

              <SectionShell
                title="Open issues"
                icon={Bug}
                description="IDS across meetings"
              >
                {openIssues.length === 0 ? (
                  <EmptyState icon={Bug} title="No open issues" description="Nice — list is clear." />
                ) : (
                  <ul className="space-y-1.5">
                    {openIssues.slice(0, 8).map((issue) => {
                      const ev = eventsById.get(issue.event_id);
                      return (
                        <li key={issue.id}>
                          <div className={cn(l10Inset, "flex items-start gap-2.5 px-3 py-2.5")}>
                            <OwnerAvatar name={issue.owner} />
                            <div className="min-w-0 flex-1">
                              <div className="truncate text-sm font-medium">{issue.description}</div>
                              <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-muted-foreground">
                                <span>{issue.owner || "Unassigned"}</span>
                                {issue.ids_stage ? (
                                  <span className="rounded bg-amber-500/10 px-1.5 py-0.5 font-semibold uppercase tracking-wide text-amber-800 dark:text-amber-200">
                                    {issue.ids_stage}
                                  </span>
                                ) : null}
                                {ev ? <span className="truncate">{ev.title}</span> : null}
                              </div>
                            </div>
                            {ev ? (
                              <Link
                                to={`/level10/${ev.id}?occ=${encodeURIComponent(
                                  issue.raised_occurrence_key || "default",
                                )}`}
                                className="shrink-0 text-xs font-medium text-primary hover:underline mt-0.5"
                              >
                                Open
                              </Link>
                            ) : null}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </SectionShell>
            </div>

            <SectionShell
              title="Activity feed"
              icon={Activity}
              description="Live across meetings"
              action={
                overview?.events?.length > 0 ? (
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {activities.length} recent
                  </span>
                ) : null
              }
            >
              <Level10ActivityFeed
                activities={activities}
                title=""
                collapsible={false}
                maxHeightClass="max-h-[28rem]"
                mineNames={[session.name, session.email].filter(Boolean)}
                emptyText="No recent activity across Perfect 10 meetings."
                renderExtra={(a) => {
                  const ev = a.event_id ? eventsById.get(a.event_id) : null;
                  if (!ev) return null;
                  return (
                    <Link
                      to={activityMeetingPath(ev, a)}
                      className="mt-1 inline-flex text-[11px] font-medium text-primary hover:underline"
                    >
                      {ev.title}
                    </Link>
                  );
                }}
              />
            </SectionShell>
          </>
        )}
      </div>
    </div>
  );
}
