import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Video,
  LayoutDashboard,
  Bug,
  Gem,
  Star,
  Newspaper,
  Activity,
  Calendar,
  ChevronRight,
  BarChart3,
} from "lucide-react";
import { useGetLevel10OverviewQuery } from "@/api/level10Api.js";
import { useSession } from "@/hooks/useSession.js";
import { useLocations } from "@/hooks/useLocations.js";
import { parseOccurrenceDate } from "@/utils/level10.js";
import { Level10ActivityFeed } from "@/components/level10/Level10ActivityFeed.jsx";
import { Button } from "@/components/ui/Button.jsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/Select.jsx";
import { cn } from "@/utils/cn.js";

function formatOccurrence(key) {
  if (!key || key === "default") return "—";
  const d = parseOccurrenceDate(key);
  return d ? d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }) : key;
}

function SummaryCard({ label, value, sub, icon: Icon, tone = "default" }) {
  const toneClasses = {
    default: "text-foreground",
    emerald: "text-emerald-700 dark:text-emerald-300",
    amber: "text-amber-700 dark:text-amber-300",
    sky: "text-sky-700 dark:text-sky-300",
  };
  return (
    <div className="rounded-lg border bg-card p-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="text-xs uppercase tracking-wide text-muted-foreground mb-1">{label}</div>
          <div className={cn("text-2xl font-bold tabular-nums", toneClasses[tone] || toneClasses.default)}>
            {value ?? "—"}
          </div>
          {sub ? <div className="text-xs text-muted-foreground mt-1">{sub}</div> : null}
        </div>
        {Icon ? (
          <div className="h-9 w-9 rounded-lg bg-muted flex items-center justify-center text-muted-foreground shrink-0">
            <Icon className="h-4 w-4" />
          </div>
        ) : null}
      </div>
    </div>
  );
}

function SectionCard({ title, icon: Icon, action, children, className }) {
  return (
    <section className={cn("rounded-lg border bg-card overflow-hidden", className)}>
      <div className="flex items-center justify-between gap-2 px-4 py-3 border-b bg-muted/20">
        <h2 className="text-sm font-semibold flex items-center gap-2">
          {Icon ? <Icon className="h-4 w-4 text-muted-foreground" /> : null}
          {title}
        </h2>
        {action}
      </div>
      <div className="p-4">{children}</div>
    </section>
  );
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

  const eventsById = useMemo(() => {
    const map = new Map();
    for (const e of overview?.events ?? []) map.set(e.id, e);
    return map;
  }, [overview?.events]);

  const activeGems = overview?.rocks ?? [];
  const openIssues = overview?.issues ?? [];
  const headlines = overview?.recent_headlines ?? [];
  const activities = overview?.activities ?? [];

  return (
    <div className="min-h-screen bg-background">
      <div className="border-b bg-card">
        <div className="max-w-[1600px] mx-auto px-4 py-3 flex items-center gap-3 flex-wrap">
          <h1 className="text-lg font-semibold flex items-center gap-2">
            <LayoutDashboard className="h-5 w-5" />
            Perfect 10 Overview
          </h1>
          <div className="ml-auto flex items-center gap-2 flex-wrap">
            {session.isSuperAdmin && !session.locationLocked && locations.length > 0 && (
              <Select value={selectedLocationRowId ?? ""} onValueChange={setSelectedLocationRowId}>
                <SelectTrigger className="h-9 w-[200px]">
                  <SelectValue placeholder="Select location" />
                </SelectTrigger>
                <SelectContent>
                  {locations.map((l) => (
                    <SelectItem key={l.id} value={l.id}>{l.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            <Link to="/level10">
              <Button size="sm" variant="outline">
                <Calendar className="h-4 w-4 mr-1.5" />Calendar
              </Button>
            </Link>
          </div>
        </div>
      </div>

      <div className="max-w-[1600px] mx-auto px-4 py-4 space-y-4">
        {isLoading ? (
          <div className="text-sm text-muted-foreground py-8 text-center">Loading overview…</div>
        ) : !locId ? (
          <div className="rounded-lg border bg-card p-8 text-center text-sm text-muted-foreground">
            Select a location to view the overview.
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <SummaryCard
                label="Open issues"
                value={overview?.open_issues_count ?? 0}
                icon={Bug}
                tone="amber"
              />
              <SummaryCard
                label="Gems on track"
                value={onTrack}
                sub={offTrack > 0 ? `${offTrack} off track` : parked > 0 ? `${parked} parked` : undefined}
                icon={Gem}
                tone="emerald"
              />
              <SummaryCard
                label="Avg meeting rating"
                value={overview?.recent_ratings_avg != null ? `${overview.recent_ratings_avg}/10` : "—"}
                icon={Star}
                tone="sky"
              />
              <SummaryCard
                label="Active meetings"
                value={overview?.events?.length ?? 0}
                icon={Video}
              />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <SectionCard title="Recent headlines" icon={Newspaper}>
                {headlines.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No headlines yet.</p>
                ) : (
                  <ul className="space-y-2">
                    {headlines.slice(0, 8).map((h) => {
                      const ev = eventsById.get(h.event_id);
                      return (
                        <li key={h.id} className="rounded-lg bg-muted/30 px-3 py-2.5 text-sm">
                          <div className="flex items-center gap-2 mb-1 flex-wrap">
                            <span className={cn(
                              "text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full",
                              h.kind === "business"
                                ? "bg-sky-500/10 text-sky-800 dark:text-sky-200"
                                : "bg-muted text-muted-foreground",
                            )}>
                              {h.kind === "business" ? "Business" : "People"}
                            </span>
                            <span className="text-xs text-muted-foreground">{formatOccurrence(h.occurrence_key)}</span>
                            {ev ? (
                              <Link
                                to={`/level10/${ev.id}${h.occurrence_key ? `?occ=${encodeURIComponent(h.occurrence_key)}` : ""}`}
                                className="text-xs text-primary hover:underline ml-auto"
                              >
                                {ev.title}
                              </Link>
                            ) : null}
                          </div>
                          <p className="text-foreground/90 leading-relaxed">{h.text}</p>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </SectionCard>

              <SectionCard title="Active gems" icon={Gem}>
                {activeGems.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No active gems.</p>
                ) : (
                  <ul className="space-y-2">
                    {activeGems.slice(0, 8).map((r) => {
                      const ev = eventsById.get(r.event_id);
                      return (
                        <li key={r.id} className="flex items-start gap-2 rounded-lg bg-muted/30 px-3 py-2 text-sm">
                          <Gem className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
                          <div className="min-w-0 flex-1">
                            <div className="font-medium truncate">{r.description}</div>
                            <div className="text-xs text-muted-foreground mt-0.5">
                              {r.owner || "Unassigned"}
                              {r.horizon ? ` · ${r.horizon}` : ""}
                            </div>
                          </div>
                          {ev ? (
                            <Link
                              to={`/level10/${ev.id}`}
                              className="text-xs text-primary hover:underline shrink-0 flex items-center gap-0.5"
                            >
                              Open<ChevronRight className="h-3 w-3" />
                            </Link>
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </SectionCard>

              <SectionCard title="Open issues" icon={Bug}>
                {openIssues.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No open issues.</p>
                ) : (
                  <ul className="space-y-2">
                    {openIssues.slice(0, 8).map((issue) => {
                      const ev = eventsById.get(issue.event_id);
                      return (
                        <li key={issue.id} className="flex items-start gap-2 rounded-lg bg-muted/30 px-3 py-2 text-sm">
                          <Bug className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
                          <div className="min-w-0 flex-1">
                            <div className="font-medium truncate">{issue.description}</div>
                            <div className="text-xs text-muted-foreground mt-0.5">
                              {issue.owner || "Unassigned"}
                            </div>
                          </div>
                          {ev ? (
                            <Link
                              to={`/level10/${ev.id}?occ=${encodeURIComponent(issue.raised_occurrence_key || "default")}`}
                              className="text-xs text-primary hover:underline shrink-0"
                            >
                              Open
                            </Link>
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </SectionCard>

              <SectionCard
                title="Activity feed"
                icon={Activity}
                action={
                  overview?.events?.length > 0 ? (
                    <span className="text-xs text-muted-foreground">Live across meetings</span>
                  ) : null
                }
              >
                <Level10ActivityFeed
                  activities={activities}
                  title=""
                  collapsible={false}
                  maxHeightClass="max-h-96"
                  mineNames={[session.name, session.email].filter(Boolean)}
                  emptyText="No recent activity across Perfect 10 meetings."
                  renderExtra={(a) => {
                    const ev = a.event_id ? eventsById.get(a.event_id) : null;
                    if (!ev) return null;
                    return (
                      <Link
                        to={`/level10/${ev.id}${a.occurrence_key ? `?occ=${encodeURIComponent(a.occurrence_key)}` : ""}`}
                        className="inline-flex text-[11px] text-primary hover:underline mt-1"
                      >
                        {ev.title}
                      </Link>
                    );
                  }}
                />
              </SectionCard>
            </div>

            {(overview?.events?.length ?? 0) > 0 ? (
              <SectionCard title="Meetings" icon={BarChart3}>
                <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {overview.events.slice(0, 12).map((ev) => (
                    <li key={ev.id}>
                      <Link
                        to={`/level10/${ev.id}`}
                        className="flex items-center gap-2 rounded-lg border bg-background px-3 py-2.5 text-sm hover:bg-muted/40 transition-colors"
                      >
                        <Video className="h-4 w-4 text-muted-foreground shrink-0" />
                        <span className="font-medium truncate flex-1">{ev.title}</span>
                        <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </SectionCard>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}
