import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { useSelector } from "react-redux";
import {
  Play,
  Pause,
  RotateCcw,
  Square,
  Clock,
  Plus,
  Pencil,
  Trash2,
  X,
  ExternalLink,
  Check,
  Newspaper,
  Bug,
  Gem,
  BarChart3,
  ListChecks,
  Flag,
  MessageCircle,
  Star,
  Activity,
  Download,
  FileSpreadsheet,
  Calendar,
  MapPin,
  Video,
  Users,
  Repeat,
} from "lucide-react";
import { toast } from "sonner";
import {
  useGetLevel10MeetingStateQuery,
  useUpsertLevel10TimerMutation,
  useCreateLevel10SegueMutation,
  useUpdateLevel10SegueMutation,
  useDeleteLevel10SegueMutation,
  useCreateLevel10RockMutation,
  useCreateLevel10HeadlineMutation,
  useDeleteLevel10HeadlineMutation,
  useCreateLevel10IssueMutation,
  useUpdateLevel10IssueMutation,
  useDeleteLevel10IssueMutation,
  useUpsertLevel10RatingMutation,
} from "@/api/level10Api.js";
import { useGetGhlUsersQuery } from "@/api/locationsApi.js";
import { getIdentity, setIdentity } from "@/utils/session.js";
import { useSession } from "@/hooks/useSession.js";
import {
  fmt,
  resolveMeetingHost,
  parseOccurrenceDate,
  scorecardQuarterFromDate,
  buildRatingTrendPoints,
  sameScorecardDay,
  recurrenceLabel,
} from "@/utils/level10.js";
import { ScorecardPanel } from "@/components/level10/ScorecardPanel.jsx";
import { GemReviewPanel } from "@/components/level10/GemReviewPanel.jsx";
import {
  PanelHeader,
  EmptyState,
  SectionLabel,
  OwnerAvatar,
  OwnerMineFilter,
  ownerMatchesMine,
  l10Card,
  l10Surface,
  l10Inset,
  l10PrimaryBtn,
} from "@/components/level10/level10Ui.jsx";
import { OfficeTodosPanel } from "@/components/OfficeTodosPanel.jsx";
import { Level10ActivityFeed } from "@/components/level10/Level10ActivityFeed.jsx";
import { Level10MeetingNavLinks } from "@/components/level10/Level10NavBar.jsx";
import { useCreateOfficeTodoMutation } from "@/api/officeTodosApi.js";
import { Button } from "@/components/ui/Button.jsx";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/Tabs.jsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/Dialog.jsx";
import { Input } from "@/components/ui/Input.jsx";
import { Textarea } from "@/components/ui/Textarea.jsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/Select.jsx";
import { Checkbox } from "@/components/ui/Checkbox.jsx";
import { cn } from "@/utils/cn.js";

const AGENDA_TABS = [
  { value: "segue", label: "Segue", icon: MessageCircle },
  { value: "scorecard", label: "Scorecard", icon: BarChart3 },
  { value: "rock-review", label: "Gem Review", icon: Gem },
  { value: "headlines", label: "Headlines", icon: Newspaper },
  { value: "issue-solver", label: "Issue Solver", icon: Bug },
  { value: "todo-review", label: "To-Dos", icon: ListChecks },
  { value: "conclude", label: "Conclude", icon: Flag },
];

const ISSUE_STATUS_LABEL = {
  open: "Open",
  solved: "Solved",
  dropped: "Dropped",
};

/** Stored as identify/discuss/solve; shown as CEC (Clarify / Explore / Commit). */
const CEC_STAGES = [
  { value: "identify", label: "Clarify", hint: "What is the real issue?" },
  { value: "discuss", label: "Explore", hint: "What caused it, and what are the options?" },
  { value: "solve", label: "Commit", hint: "What decision or action are we taking?" },
];

const DECIPHER_OPTIONS = [
  { value: "issue", label: "Issue", hint: "A problem to solve" },
  { value: "task", label: "To-Do", hint: "A single action item" },
  { value: "rock", label: "Gem", hint: "A priority (quarterly or yearly)" },
];

function formatMeetingDate(occurrenceKey) {
  if (!occurrenceKey || occurrenceKey === "default") return "—";
  const d = new Date(occurrenceKey);
  return Number.isNaN(d.getTime()) ? occurrenceKey : d.toLocaleDateString();
}

function meetingWhenLabel(event, occurrenceKey) {
  const occ = parseOccurrenceDate(occurrenceKey);
  const start = occ || parseOccurrenceDate(event?.starts_at);
  if (!start) return null;
  return start.toLocaleString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function meetingEndLabel(event, occurrenceKey, durationMs) {
  const occ = parseOccurrenceDate(occurrenceKey);
  const start = occ || parseOccurrenceDate(event?.starts_at);
  if (!start || !durationMs) return null;
  const end = new Date(start.getTime() + durationMs);
  return end.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

function apiError(err, fallback) {
  const data = err?.data;
  if (data?.data?.error) return String(data.data.error);
  if (data?.error) return String(data.error);
  if (data?.detail) return String(data.detail);
  if (Array.isArray(data?.errors) && data.errors[0]?.detail) return String(data.errors[0].detail);
  if (typeof data === "object" && data !== null) {
    const first = Object.values(data).flat?.()?.[0];
    if (first) return String(first);
  }
  return err?.message || fallback;
}

export function Level10MeetingPage() {
  const { eventId } = useParams();
  const [searchParams] = useSearchParams();
  const occ = searchParams.get("occ");
  const occurrenceKey = occ || "default";
  const session = useSession();

  useEffect(() => {
    if (session.name || session.email) {
      setIdentity({ name: session.name, email: session.email });
    }
  }, [session.name, session.email]);

  const { data: meetingState, isLoading: loading } = useGetLevel10MeetingStateQuery(
    { eventId, occurrence_key: occurrenceKey },
    { pollingInterval: 3000 },
  );

  const event = meetingState?.event ?? null;
  const timer = meetingState?.timer ?? null;
  const segues = meetingState?.segues ?? [];
  const measurables = meetingState?.measurables ?? [];
  const mValues = meetingState?.measurable_values ?? [];
  const rocks = meetingState?.rocks ?? [];
  const rockStatuses = meetingState?.rock_statuses ?? [];
  const rockNotes = meetingState?.rock_notes ?? [];
  const rockSubtasks = meetingState?.rock_subtasks ?? [];
  const headlines = meetingState?.headlines ?? [];
  const headlinesHistory = meetingState?.headlines_history ?? [];
  const ratings = meetingState?.ratings ?? [];
  const ratingsHistory = meetingState?.ratings_history ?? [];
  const issues = meetingState?.issues ?? [];
  const valueEntries = meetingState?.measurable_value_entries ?? [];
  const activities = meetingState?.activities ?? [];

  const locId = event?.location_id ?? null;
  const { data: usersData } = useGetGhlUsersQuery(
    locId ? { location_id: locId } : undefined,
    { skip: !locId },
  );
  const users = useMemo(
    () => (usersData?.users ?? []).map((u) => ({
      ghl_id: u.ghl_id ?? u.id,
      name: u.name ?? null,
      email: u.email ?? null,
    })),
    [usersData],
  );

  const [, force] = useState(0);
  const tickRef = useRef(null);
  const [agendaTab, setAgendaTab] = useState("segue");
  const [postOpen, setPostOpen] = useState(false);
  const [editing, setEditing] = useState(null);

  const [upsertTimer] = useUpsertLevel10TimerMutation();
  const [deleteSegue] = useDeleteLevel10SegueMutation();

  useEffect(() => {
    if (timer?.status === "running") {
      tickRef.current = setInterval(() => force((x) => x + 1), 250);
      return () => { if (tickRef.current) clearInterval(tickRef.current); };
    }
    return undefined;
  }, [timer?.status]);

  const durationMs = useMemo(() => {
    const dm = event?.duration_minutes
      ?? (event?.ends_at ? Math.max(1, Math.round((new Date(event.ends_at).getTime() - new Date(event.starts_at).getTime()) / 60000)) : 60);
    return dm * 60_000;
  }, [event]);

  const elapsedMs = useMemo(() => {
    if (!timer) return 0;
    let base = Number(timer.elapsed_ms) || 0;
    if (timer.status === "running" && timer.started_at) {
      base += Date.now() - new Date(timer.started_at).getTime();
    }
    return base;
  }, [timer, timer?.status === "running" ? Date.now() : 0]); // eslint-disable-line react-hooks/exhaustive-deps

  const remaining = Math.max(0, durationMs - elapsedMs);
  const status = timer?.status || "idle";

  async function upsertTimerPatch(patch) {
    try {
      await upsertTimer({
        eventId,
        occurrence_key: occurrenceKey,
        duration_minutes: Math.round(durationMs / 60000),
        status: timer?.status || "idle",
        elapsed_ms: timer?.elapsed_ms || 0,
        started_at: timer?.started_at || null,
        ...patch,
      }).unwrap();
    } catch (err) {
      toast.error(apiError(err, "Failed to update timer"));
    }
  }

  async function onStart() {
    await upsertTimerPatch({ status: "running", started_at: new Date().toISOString() });
  }
  async function onPause() {
    if (!timer || timer.status !== "running" || !timer.started_at) return;
    const addMs = Date.now() - new Date(timer.started_at).getTime();
    await upsertTimerPatch({
      status: "paused",
      started_at: null,
      elapsed_ms: (Number(timer.elapsed_ms) || 0) + addMs,
    });
  }
  async function onResume() {
    await upsertTimerPatch({ status: "running", started_at: new Date().toISOString() });
  }
  async function onStop() {
    let elapsed = Number(timer?.elapsed_ms) || 0;
    if (timer?.status === "running" && timer.started_at) {
      elapsed += Date.now() - new Date(timer.started_at).getTime();
    }
    await upsertTimerPatch({
      status: "stopped",
      started_at: null,
      elapsed_ms: elapsed,
    });
  }
  async function onReset() {
    await upsertTimerPatch({ status: "idle", started_at: null, elapsed_ms: 0 });
  }

  const hostIds = useMemo(() => {
    if (!event) return [];
    if (event.host_ghl_user_ids?.length > 0) return event.host_ghl_user_ids;
    return event.host_ghl_user_id ? [event.host_ghl_user_id] : [];
  }, [event]);

  const attendeeIds = useMemo(() => {
    if (!event) return [];
    const set = new Set(event.participant_ghl_user_ids || []);
    for (const h of hostIds) set.add(h);
    return Array.from(set);
  }, [event, hostIds]);

  function userLabel(id) {
    const u = users.find((x) => x.ghl_id === id);
    return u?.name || u?.email || id;
  }

  const identity = getIdentity();
  const identityKey = session.ghlUserId || identity?.email || identity?.name || null;
  const mineNames = useMemo(
    () => [session.name, session.email, identity?.name, identity?.email].filter(Boolean),
    [session.name, session.email, identity?.name, identity?.email],
  );

  const isHost = useMemo(
    () => resolveMeetingHost({
      hostIds,
      session: {
        ghlUserId: session.ghlUserId,
        name: session.name,
        email: session.email,
        isSuperAdmin: session.isSuperAdmin,
      },
      users,
    }),
    [hostIds, session.ghlUserId, session.name, session.email, session.isSuperAdmin, users],
  );

  function canModify(s) {
    if (identityKey && s.author_identity && s.author_identity === identityKey) return true;
    if (session.name && s.author_name === session.name) return true;
    if (identity?.name && s.author_name === identity.name) return true;
    if (isHost) return true;
    return false;
  }

  async function handleDelete(s) {
    if (!confirm("Delete this segue post?")) return;
    try {
      await deleteSegue({ eventId, segueId: s.id, occurrence_key: occurrenceKey }).unwrap();
      toast.success("Segue deleted");
    } catch (err) {
      toast.error(apiError(err, "Failed to delete segue"));
    }
  }

  const agendaIndex = AGENDA_TABS.findIndex((t) => t.value === agendaTab);
  const minutes = event ? Math.round(durationMs / 60000) : null;
  const recurrence = event ? recurrenceLabel(event) : null;
  const whenLabel = event ? meetingWhenLabel(event, occurrenceKey) : null;
  const endTimeLabel = event ? meetingEndLabel(event, occurrenceKey, durationMs) : null;
  const locationOnline = event?.location_type === "online";
  const locationValue = event?.location_value?.trim() || null;
  const timezone = event?.timezone || null;

  const statusLabel =
    status === "running" ? "Running"
      : status === "paused" ? "Paused"
        : status === "stopped" ? "Ended"
          : "Ready";

  const statusDot =
    status === "running" ? "bg-emerald-500"
      : status === "paused" ? "bg-amber-500"
        : status === "stopped" ? "bg-muted-foreground"
          : "bg-emerald-500";

  const peopleList = useMemo(() => {
    const ids = attendeeIds.length ? attendeeIds : hostIds;
    const sessionIds = new Set(
      [session.ghlUserId].filter(Boolean).map(String),
    );
    const sessionName = (session.name || "").trim().toLowerCase();
    const sessionEmail = (session.email || "").trim().toLowerCase();

    return ids.map((id) => {
      const label = userLabel(id);
      const labelLower = String(label || "").trim().toLowerCase();
      const isYou =
        sessionIds.has(String(id))
        || (sessionName && labelLower === sessionName)
        || (sessionEmail && labelLower === sessionEmail);
      return {
        id,
        label,
        isHost: hostIds.includes(id),
        isYou,
      };
    });
  }, [attendeeIds, hostIds, session.ghlUserId, session.name, session.email, users]);

  return (
    <div className="min-h-screen bg-muted/30">
      <header className="sticky top-0 z-40 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80 border-b border-border/50 shadow-sm">
        <div className="max-w-[1600px] mx-auto px-4 py-3.5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="min-w-0 flex-1">
              <div className="mb-1.5 flex flex-wrap items-center gap-2">
                <Link
                  to="/level10"
                  className="inline-flex items-center gap-1.5 text-sm font-semibold tracking-tight text-foreground hover:opacity-90"
                >
                  <Video className="h-4 w-4 text-primary" strokeWidth={1.75} />
                  Perfect 10
                </Link>
                <span className="text-muted-foreground/40">·</span>
                <Level10MeetingNavLinks />
              </div>
              <h1 className="text-2xl sm:text-[1.75rem] font-bold tracking-tight text-foreground leading-tight truncate">
                {event?.title || (loading ? "Loading…" : "—")}
              </h1>
              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm text-muted-foreground">
                {whenLabel && (
                  <span className="inline-flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5 shrink-0 opacity-70" />
                    <span className="text-foreground/80">
                      {whenLabel}
                      {endTimeLabel ? ` – ${endTimeLabel}` : ""}
                    </span>
                  </span>
                )}
                {minutes != null && (
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5 shrink-0 opacity-70" />
                    {minutes} min
                  </span>
                )}
                {recurrence && (
                  <span className="inline-flex items-center gap-1.5">
                    <Repeat className="h-3.5 w-3.5 shrink-0 opacity-70" />
                    {recurrence}
                  </span>
                )}
                {(locationValue || event?.location_type) && (
                  <span className="inline-flex items-center gap-1.5 min-w-0 max-w-full">
                    {locationOnline
                      ? <Video className="h-3.5 w-3.5 shrink-0 opacity-70" />
                      : <MapPin className="h-3.5 w-3.5 shrink-0 opacity-70" />}
                    {locationValue ? (
                      locationOnline ? (
                        <a
                          href={locationValue}
                          target="_blank"
                          rel="noreferrer"
                          className="text-primary hover:underline inline-flex items-center gap-1 truncate max-w-[14rem] sm:max-w-xs"
                        >
                          <span className="truncate">{locationValue}</span>
                          <ExternalLink className="h-3 w-3 shrink-0" />
                        </a>
                      ) : (
                        <span className="truncate max-w-[14rem] sm:max-w-xs">{locationValue}</span>
                      )
                    ) : (
                      <span>{locationOnline ? "Online" : "In person"}</span>
                    )}
                  </span>
                )}
                {timezone && (
                  <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground/80">
                    {timezone}
                  </span>
                )}
                <span className="inline-flex items-center gap-1.5">
                  <Users className="h-3.5 w-3.5 shrink-0 opacity-70" />
                  {peopleList.length} {peopleList.length === 1 ? "person" : "people"}
                </span>
                <span className="hidden sm:inline text-xs text-muted-foreground/70">
                  Live for everyone in this room
                </span>
              </div>
            </div>

            <div className="flex items-center gap-3 rounded-2xl bg-card px-4 py-3 ring-1 ring-black/[0.05] dark:ring-white/[0.08] shadow-sm w-full lg:w-auto">
              <div className="min-w-[5.5rem]">
                <div
                  className={cn(
                    "text-2xl font-mono font-bold tabular-nums tracking-tight leading-none",
                    remaining === 0 && status !== "idle" ? "text-destructive" : "text-foreground",
                  )}
                >
                  {fmt(status === "idle" ? durationMs : remaining)}
                </div>
                <div className="mt-1.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                  <span className={cn("h-1.5 w-1.5 rounded-full", statusDot, status === "running" && "animate-pulse")} />
                  {statusLabel}
                </div>
              </div>
              <div className="h-10 w-px bg-border/60 shrink-0" />
              <div className="flex items-center gap-1.5 flex-wrap">
                {status === "idle" && (
                  <Button className="h-10 rounded-xl px-4 font-semibold" onClick={onStart}>
                    <Play className="h-4 w-4" />Start
                  </Button>
                )}
                {status === "running" && (
                  <>
                    <Button variant="secondary" className="h-10 rounded-xl" onClick={onPause}>
                      <Pause className="h-4 w-4" />Pause
                    </Button>
                    <Button variant="ghost" size="icon" className="h-10 w-10 rounded-xl text-destructive hover:text-destructive" onClick={onStop} title="Stop">
                      <Square className="h-4 w-4" />
                    </Button>
                    <Button variant="ghost" size="icon" className="h-10 w-10 rounded-xl" onClick={onReset} title="Reset">
                      <RotateCcw className="h-4 w-4" />
                    </Button>
                  </>
                )}
                {status === "paused" && (
                  <>
                    <Button className="h-10 rounded-xl px-4 font-semibold" onClick={onResume}>
                      <Play className="h-4 w-4" />Resume
                    </Button>
                    <Button variant="ghost" size="icon" className="h-10 w-10 rounded-xl text-destructive hover:text-destructive" onClick={onStop} title="Stop">
                      <Square className="h-4 w-4" />
                    </Button>
                    <Button variant="ghost" size="icon" className="h-10 w-10 rounded-xl" onClick={onReset} title="Reset">
                      <RotateCcw className="h-4 w-4" />
                    </Button>
                  </>
                )}
                {status === "stopped" && (
                  <Button variant="secondary" className="h-10 rounded-xl" onClick={onReset}>
                    <RotateCcw className="h-4 w-4" />Reset
                  </Button>
                )}
              </div>
            </div>
          </div>
        </div>
      </header>

      <div className="max-w-[1600px] mx-auto px-4 py-5 grid grid-cols-1 lg:grid-cols-[240px_minmax(0,1fr)] gap-5">
        <aside className="space-y-5 lg:sticky lg:top-[7.5rem] lg:self-start lg:max-h-[calc(100vh-8rem)] lg:overflow-y-auto">
          <nav aria-label="Meeting agenda">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2.5 px-1">
              Agenda
            </h3>
            <Tabs value={agendaTab} onValueChange={setAgendaTab} orientation="vertical">
              <TabsList className="flex flex-col h-auto w-full bg-transparent p-0 gap-0.5">
                {AGENDA_TABS.map((t, idx) => {
                  const done = idx < agendaIndex;
                  const current = idx === agendaIndex;
                  const upcoming = idx > agendaIndex;
                  return (
                    <TabsTrigger
                      key={t.value}
                      value={t.value}
                      className={cn(
                        "w-full justify-start gap-2.5 rounded-lg px-2.5 py-2 h-auto text-sm font-medium shadow-none border border-transparent",
                        "data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-sm data-[state=active]:border-border/60",
                        done && "text-muted-foreground",
                        upcoming && "text-muted-foreground/75",
                      )}
                    >
                      <span
                        className={cn(
                          "flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold",
                          current && "bg-primary text-primary-foreground",
                          done && "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
                          upcoming && "bg-muted text-muted-foreground",
                        )}
                      >
                        {done ? <Check className="h-3.5 w-3.5" strokeWidth={2.5} /> : idx + 1}
                      </span>
                      <span className="truncate text-left">{t.label}</span>
                    </TabsTrigger>
                  );
                })}
              </TabsList>
            </Tabs>
          </nav>

          <div className="pt-4 border-t border-border/50">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2.5 px-1">
              People · {peopleList.length}
            </h3>
            {!session.ghlUserId && !session.name && !session.email ? (
              <p className="px-1 mb-2 text-[11px] text-amber-700 dark:text-amber-300 leading-snug">
                Sign in via GHL to identify your role.
              </p>
            ) : null}
            <div className="space-y-0.5">
              {peopleList.map((person) => (
                <div key={person.id} className="flex items-center gap-2.5 rounded-lg px-1.5 py-1.5 text-sm">
                  <OwnerAvatar name={person.label} size="md" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium text-foreground/90 leading-tight">
                      {person.label}
                      {person.isYou ? (
                        <span className="ml-1.5 text-[10px] font-normal text-muted-foreground">(you)</span>
                      ) : null}
                    </div>
                  </div>
                  {person.isHost ? (
                    <span className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground shrink-0">
                      Host
                    </span>
                  ) : null}
                </div>
              ))}
              {peopleList.length === 0 ? (
                <div className="px-1 text-xs text-muted-foreground">No people listed</div>
              ) : null}
            </div>
          </div>

          <MeetingActivitySection
            activities={activities}
            mineNames={mineNames}
          />

          <MeetingReportsCard eventId={eventId} />
        </aside>

        <div className={cn(l10Card, "min-h-[420px] min-w-0 overflow-hidden bg-background")}>
          {agendaTab === "segue" ? (
            <SeguePanel
              segues={segues}
              canModify={canModify}
              onPostClick={() => { setEditing(null); setPostOpen(true); }}
              onEdit={(s) => { setEditing(s); setPostOpen(true); }}
              onDelete={handleDelete}
            />
          ) : agendaTab === "scorecard" ? (
            <ScorecardPanel
              eventId={eventId}
              event={event}
              occurrenceKey={occurrenceKey}
              measurables={measurables}
              values={mValues}
              valueEntries={valueEntries}
              isHost={isHost}
              users={users}
            />
          ) : agendaTab === "rock-review" ? (
            <GemReviewPanel
              eventId={eventId}
              event={event}
              occurrenceKey={occurrenceKey}
              rocks={rocks}
              statuses={rockStatuses}
              rockNotes={rockNotes}
              rockSubtasks={rockSubtasks}
              isHost={isHost}
              users={users}
              session={session}
              identityKey={identityKey}
              mineNames={mineNames}
            />
          ) : agendaTab === "headlines" ? (
            <HeadlinesPanel
              eventId={eventId}
              occurrenceKey={occurrenceKey}
              headlines={headlines}
              headlinesHistory={headlinesHistory}
            />
          ) : agendaTab === "issue-solver" ? (
            <IssueSolverPanel
              eventId={eventId}
              occurrenceKey={occurrenceKey}
              issues={issues}
              isHost={isHost}
              users={users}
              locationId={locId}
              onNavigateAgenda={setAgendaTab}
              mineNames={mineNames}
            />
          ) : agendaTab === "todo-review" ? (
            <div className="p-6 sm:p-8">
              <PanelHeader
                icon={ListChecks}
                title="To-Dos"
                description="Review commitments · check off what’s done · about 5 minutes"
              />
              <OfficeTodosPanel
                locationId={locId}
                eventId={eventId}
                occurrenceKey={occurrenceKey}
                users={users}
                enableHeadlinePromote
                embedded
                mineNames={mineNames}
              />
            </div>
          ) : agendaTab === "conclude" ? (
            <ConcludePanel
              eventId={eventId}
              occurrenceKey={occurrenceKey}
              ratings={ratings}
              ratingsHistory={ratingsHistory}
              isHost={isHost}
              attendeeIds={attendeeIds}
              users={users}
            />
          ) : (
            <div className="p-8 text-sm text-muted-foreground">
              {AGENDA_TABS.find((t) => t.value === agendaTab)?.label} — coming soon.
            </div>
          )}
        </div>
      </div>

      <PostSegueDialog
        open={postOpen}
        onOpenChange={(o) => { setPostOpen(o); if (!o) setEditing(null); }}
        eventId={eventId}
        occurrenceKey={occurrenceKey}
        editing={editing}
      />
    </div>
  );
}

function MeetingActivitySection({ activities, mineNames = [] }) {
  return (
    <div className={cn(l10Surface, "p-3")}>
      <Level10ActivityFeed
        activities={activities}
        collapsible
        defaultOpen
        maxHeightClass="max-h-72"
        mineNames={mineNames}
        emptyText="No activity yet — good news, scorecard, gems, issues, to-dos, and ratings will show up here."
      />
    </div>
  );
}

function MeetingReportsCard({ eventId }) {
  const [downloading, setDownloading] = useState(false);
  const accessToken = useSelector((s) => s.auth?.accessToken);

  async function downloadFullReport() {
    if (!eventId) return;
    setDownloading(true);
    try {
      const baseUrl = import.meta.env.VITE_API_URL || "/api/v1";
      const res = await fetch(
        `${baseUrl}/level10/events/${eventId}/report/?type=all&export=xlsx`,
        {
          headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
        },
      );
      if (!res.ok) {
        throw new Error(`Download failed (${res.status})`);
      }
      const blob = await res.blob();
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "perfect10-report.xlsx";
      a.click();
      URL.revokeObjectURL(a.href);
      toast.success("Report downloaded — Excel with all sections");
    } catch (err) {
      toast.error(apiError(err, "Failed to download report"));
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div className={cn(l10Surface, "p-3 space-y-2.5")}>
      <div className="flex items-center gap-2">
        <FileSpreadsheet className="h-4 w-4 text-muted-foreground" />
        <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Reports</h3>
      </div>
      {/* <p className="text-[11px] text-muted-foreground leading-snug">
        One download with scorecard, good news, headlines, gems, issues, ratings, and activity.
      </p> */}
      <Button
        size="sm"
        variant="outline"
        className="w-full h-9 rounded-lg"
        disabled={downloading || !eventId}
        onClick={downloadFullReport}
      >
        <Download className="h-3.5 w-3.5 mr-1.5" />
        {downloading ? "Downloading…" : "Download report"}
      </Button>
    </div>
  );
}

function SeguePanel({ segues, canModify, onPostClick, onEdit, onDelete }) {
  return (
    <div className="p-6 sm:p-8">
      <PanelHeader
        icon={MessageCircle}
        title="Segue"
        description="Share good news for this meeting day. Open the upcoming occurrence anytime to post before the meeting."
        action={
          <Button className={l10PrimaryBtn} onClick={onPostClick}>
            <Plus className="h-4 w-4" />Post a Segue
          </Button>
        }
      />
      <div className={cn(l10Surface, "p-5")}>
        <SectionLabel>Share your good news</SectionLabel>
        {segues.length === 0 ? (
          <EmptyState
            icon={MessageCircle}
            title="No segues yet"
            description="Be the first to share a win, shout-out, or bit of good news."
            action={
              <Button className={l10PrimaryBtn} onClick={onPostClick}>
                <Plus className="h-4 w-4" />Post a Segue
              </Button>
            }
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {segues.map((s) => (
              <div key={s.id} className={cn(l10Inset, "p-4 flex flex-col bg-card")}>
                <div className="flex items-start justify-between gap-2 mb-2">
                  <div>
                    <div className="font-semibold text-foreground">{s.author_name}</div>
                    {s.created_at ? (
                      <div className="text-[10px] text-muted-foreground mt-0.5">
                        {new Date(s.created_at).toLocaleDateString(undefined, {
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                        })}
                        {s.occurrence_key && s.occurrence_key !== "default" ? (
                          <span className="ml-1 opacity-70">
                            · {formatMeetingDate(s.occurrence_key)}
                          </span>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                  {canModify(s) && (
                    <div className="flex items-center gap-1 -mr-1 -mt-1">
                      <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => onEdit(s)}>
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button size="icon" variant="ghost" className="h-7 w-7 text-destructive hover:text-destructive" onClick={() => onDelete(s)}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  )}
                </div>
                <div className="text-sm whitespace-pre-wrap text-foreground/90 leading-relaxed">{s.body}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function PostSegueDialog({ open, onOpenChange, eventId, occurrenceKey, editing }) {
  const [name, setName] = useState("");
  const [body, setBody] = useState("");
  const [saving, setSaving] = useState(false);
  const [createSegue] = useCreateLevel10SegueMutation();
  const [updateSegue] = useUpdateLevel10SegueMutation();

  useEffect(() => {
    if (!open) return;
    if (editing) {
      setName(editing.author_name);
      setBody(editing.body);
    } else {
      const id = getIdentity();
      setName(id?.name || "");
      setBody("");
    }
  }, [open, editing]);

  async function submit() {
    const n = name.trim();
    const b = body.trim();
    if (!n) return toast.error("Please enter your name");
    if (!b) return toast.error("Please enter a description");
    setSaving(true);
    const identityKey = (() => {
      const id = getIdentity();
      return id?.email || id?.name || n;
    })();
    const existing = getIdentity();
    if (!existing || existing.name !== n) {
      setIdentity({ name: n, email: existing?.email });
    }
    try {
      if (editing) {
        await updateSegue({
          eventId,
          segueId: editing.id,
          occurrence_key: occurrenceKey,
          author_name: n,
          body: b,
        }).unwrap();
        toast.success("Segue updated");
      } else {
        await createSegue({
          eventId,
          occurrence_key: occurrenceKey,
          author_name: n,
          author_identity: identityKey,
          body: b,
        }).unwrap();
        toast.success("Segue posted");
      }
      onOpenChange(false);
    } catch (err) {
      toast.error(apiError(err, "Failed to save segue"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{editing ? "Edit segue" : "Post a segue"}</DialogTitle>
          <DialogDescription>Share your good news — personal or professional.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">Your name</label>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">Description</label>
            <Textarea value={body} onChange={(e) => setBody(e.target.value)} placeholder="Share what's going well…" rows={5} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>Cancel</Button>
          <Button onClick={submit} disabled={saving}>{editing ? "Save changes" : "Post segue"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function HeadlinesPanel({ eventId, occurrenceKey, headlines, headlinesHistory = [] }) {
  const [kind, setKind] = useState("people");
  const [text, setText] = useState("");
  const [adding, setAdding] = useState(false);
  const [reportYear, setReportYear] = useState(() => {
    const d = parseOccurrenceDate(occurrenceKey);
    return d?.getFullYear() ?? new Date().getFullYear();
  });
  const [createHeadline] = useCreateLevel10HeadlineMutation();
  const [deleteHeadlineMut] = useDeleteLevel10HeadlineMutation();

  const reportYearOptions = useMemo(() => {
    const years = new Set([reportYear]);
    for (const h of headlinesHistory) {
      const d = parseOccurrenceDate(h.occurrence_key);
      if (d) years.add(d.getFullYear());
    }
    return [...years].sort((a, b) => b - a);
  }, [headlinesHistory, reportYear]);

  const yearHeadlines = useMemo(
    () => headlinesHistory.filter((h) => {
      const d = parseOccurrenceDate(h.occurrence_key);
      return d && d.getFullYear() === reportYear;
    }),
    [headlinesHistory, reportYear],
  );

  async function addHeadline() {
    const t = text.trim();
    if (!t) return toast.error("Headline is required");
    setAdding(true);
    try {
      await createHeadline({ eventId, occurrence_key: occurrenceKey, kind, text: t }).unwrap();
      setText("");
    } catch (err) {
      toast.error(apiError(err, "Failed to add headline"));
    } finally {
      setAdding(false);
    }
  }

  async function removeHeadline(h) {
    try {
      await deleteHeadlineMut({ eventId, headlineId: h.id, occurrence_key: occurrenceKey }).unwrap();
    } catch (err) {
      toast.error(apiError(err, "Failed to delete headline"));
    }
  }

  return (
    <div className="p-6 sm:p-8">
      <PanelHeader
        icon={Newspaper}
        title="Headlines"
        description="Customer & employee headlines · 5 minutes"
      />
      <div className={cn(l10Surface, "p-5")}>
        <SectionLabel>Today&apos;s Headlines</SectionLabel>
        <div className="space-y-3">
          {headlines.length === 0 ? (
            <EmptyState
              icon={Newspaper}
              title="No headlines yet"
              description="Share customer wins, employee updates, or announcements."
            />
          ) : (
            headlines.map((h) => (
              <div
                key={h.id}
                className={cn(l10Inset, "bg-card px-4 py-3.5 flex items-start gap-3 group")}
              >
                <div className="h-9 w-9 rounded-full bg-muted flex items-center justify-center shrink-0 text-muted-foreground">
                  {h.kind === "business" ? "🎉" : "💬"}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-0.5">
                    <span className={cn(
                      "text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full",
                      h.kind === "business"
                        ? "bg-sky-500/10 text-sky-800 dark:text-sky-200"
                        : "bg-muted text-muted-foreground",
                    )}>
                      {h.kind === "business" ? "Business" : "People"}
                    </span>
                  </div>
                  <div className="text-sm text-foreground leading-relaxed">{h.text}</div>
                </div>
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-8 w-8 opacity-0 group-hover:opacity-100 text-destructive hover:text-destructive"
                  onClick={() => removeHeadline(h)}
                  title="Delete headline"
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            ))
          )}
        </div>
        <div className="mt-4 grid grid-cols-1 md:grid-cols-[160px_1fr_auto] gap-2">
          <Select value={kind} onValueChange={setKind}>
            <SelectTrigger className="h-11 rounded-xl"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="people">People</SelectItem>
              <SelectItem value="business">Business</SelectItem>
            </SelectContent>
          </Select>
          <Input
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") addHeadline(); }}
            placeholder="Headline…"
            className="h-11 rounded-xl"
          />
          <Button className={l10PrimaryBtn} onClick={addHeadline} disabled={adding}>
            <Plus className="h-4 w-4" />Add Headline
          </Button>
        </div>
      </div>

      <div className={cn(l10Surface, "mt-6 p-5")}>
        <div className="flex items-center justify-between gap-3 mb-3 flex-wrap">
          <SectionLabel className="mb-0">Year report</SectionLabel>
          <Select value={String(reportYear)} onValueChange={(v) => setReportYear(Number(v))}>
            <SelectTrigger className="h-9 w-[100px] rounded-lg"><SelectValue /></SelectTrigger>
            <SelectContent>
              {reportYearOptions.map((y) => (
                <SelectItem key={y} value={String(y)}>{y}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {yearHeadlines.length === 0 ? (
          <EmptyState
            icon={Newspaper}
            title={`No headlines for ${reportYear}`}
            description="Headlines from meetings this year will appear here."
          />
        ) : (
          <div className="space-y-2 max-h-64 overflow-y-auto">
            {yearHeadlines.map((h) => (
              <div key={h.id} className={cn(l10Inset, "bg-card px-3 py-2.5 flex items-start gap-3 text-sm")}>
                <span className="text-xs text-muted-foreground whitespace-nowrap shrink-0 pt-0.5">
                  {formatMeetingDate(h.occurrence_key)}
                </span>
                <span className={cn(
                  "text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full shrink-0",
                  h.kind === "business"
                    ? "bg-sky-500/10 text-sky-800 dark:text-sky-200"
                    : "bg-muted text-muted-foreground",
                )}>
                  {h.kind === "business" ? "Business" : "People"}
                </span>
                <span className="flex-1 min-w-0">{h.text}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}


function IssueSolverPanel({ eventId, occurrenceKey, issues, isHost, users, locationId, onNavigateAgenda, mineNames = [] }) {
  const [newDesc, setNewDesc] = useState("");
  const [newOwner, setNewOwner] = useState("");
  const [newDecipher, setNewDecipher] = useState("");
  const [adding, setAdding] = useState(false);
  const [showSolved, setShowSolved] = useState(false);
  const [ownerFilter, setOwnerFilter] = useState("all");
  const [editingId, setEditingId] = useState(null);
  const [editDesc, setEditDesc] = useState("");
  const [editOwner, setEditOwner] = useState("");
  const [convertingId, setConvertingId] = useState(null);

  const [createIssue] = useCreateLevel10IssueMutation();
  const [updateIssue] = useUpdateLevel10IssueMutation();
  const [deleteIssueMut] = useDeleteLevel10IssueMutation();
  const [createRock] = useCreateLevel10RockMutation();
  const [createOfficeTodo] = useCreateOfficeTodoMutation();
  const session = useSession();

  const ownerOptions = useMemo(
    () => users.map((u) => u.name).filter(Boolean),
    [users],
  );

  const visibleIssues = useMemo(() => {
    const sorted = [...issues].sort((a, b) => {
      const order = { open: 0, solved: 1, dropped: 2 };
      const diff = (order[a.status] ?? 9) - (order[b.status] ?? 9);
      if (diff !== 0) return diff;
      return (a.sort_order ?? 0) - (b.sort_order ?? 0);
    });
    let list = showSolved ? sorted : sorted.filter((i) => i.status === "open");
    if (ownerFilter === "mine") {
      list = list.filter((i) => ownerMatchesMine(i.owner, mineNames));
    } else if (ownerFilter === "unassigned") {
      list = list.filter((i) => !String(i.owner || "").trim());
    }
    return list;
  }, [issues, showSolved, ownerFilter, mineNames]);

  const ownerFilterCounts = useMemo(() => {
    const base = showSolved ? issues : issues.filter((i) => i.status === "open");
    return {
      all: base.length,
      mine: base.filter((i) => ownerMatchesMine(i.owner, mineNames)).length,
      unassigned: base.filter((i) => !String(i.owner || "").trim()).length,
    };
  }, [issues, showSolved, mineNames]);

  const openCount = useMemo(
    () => issues.filter((i) => i.status === "open").length,
    [issues],
  );

  async function addIssue() {
    const description = newDesc.trim();
    if (!description) return toast.error("Issue description is required");
    setAdding(true);
    try {
      await createIssue({
        eventId,
        occurrence_key: occurrenceKey,
        description,
        owner: newOwner.trim() || null,
        raised_occurrence_key: occurrenceKey,
        decipher_type: newDecipher || null,
        sort_order: issues.length,
      }).unwrap();
      setNewDesc("");
      setNewOwner("");
      setNewDecipher("");
      toast.success("Issue added");
    } catch (err) {
      toast.error(apiError(err, "Failed to add issue"));
    } finally {
      setAdding(false);
    }
  }

  async function patchIssue(issue, patch) {
    try {
      await updateIssue({
        eventId,
        issueId: issue.id,
        occurrence_key: occurrenceKey,
        ...patch,
      }).unwrap();
    } catch (err) {
      toast.error(apiError(err, "Failed to update issue"));
    }
  }

  async function setIdsStage(issue, stage) {
    await patchIssue(issue, {
      ids_stage: issue.ids_stage === stage ? null : stage,
      status: issue.status === "solved" ? "open" : issue.status,
    });
  }

  async function setStatus(issue, status) {
    await patchIssue(issue, {
      status,
      solved_occurrence_key: status === "solved" ? occurrenceKey : null,
      ids_stage: status === "solved" ? "solve" : issue.ids_stage,
    });
    if (status === "solved") toast.success("Issue marked solved");
  }

  async function setDecipher(issue, decipher_type) {
    await patchIssue(issue, { decipher_type: decipher_type || null });
  }

  function startEdit(issue) {
    setEditingId(issue.id);
    setEditDesc(issue.description);
    setEditOwner(issue.owner || "");
  }

  async function saveEdit(issue) {
    await patchIssue(issue, {
      description: editDesc.trim() || issue.description,
      owner: editOwner.trim() || null,
    });
    setEditingId(null);
    toast.success("Issue updated");
  }

  async function removeIssue(issue) {
    if (!confirm(`Delete issue "${issue.description}"?`)) return;
    try {
      await deleteIssueMut({ eventId, issueId: issue.id, occurrence_key: occurrenceKey }).unwrap();
      toast.success("Issue deleted");
    } catch (err) {
      toast.error(apiError(err, "Failed to delete issue"));
    }
  }

  async function convertToTodo(issue) {
    if (!locationId) {
      toast.error("Location is required to create a to-do");
      return;
    }
    if (!eventId) {
      toast.error("Event is required to create a to-do");
      return;
    }
    const meetingDate = parseOccurrenceDate(occurrenceKey) || new Date();
    const dueDate = meetingDate.toISOString().slice(0, 10);
    setConvertingId(issue.id);
    try {
      const todo = await createOfficeTodo({
        title: issue.description,
        who: issue.owner?.trim() || "All",
        due_date: dueDate,
        location_id: locationId,
        event_id: eventId,
        created_by: session.name || undefined,
      }).unwrap();
      await updateIssue({
        eventId,
        issueId: issue.id,
        occurrence_key: occurrenceKey,
        converted_todo_id: todo.id,
      }).unwrap();
      toast.success("Created to-do from issue — mark issue solved when ready");
    } catch (err) {
      toast.error(apiError(err, "Failed to create to-do"));
    } finally {
      setConvertingId(null);
    }
  }

  async function convertToRock(issue) {
    const meetingDate = parseOccurrenceDate(occurrenceKey) || new Date();
    setConvertingId(issue.id);
    try {
      const rock = await createRock({
        eventId,
        occurrence_key: occurrenceKey,
        description: issue.description,
        owner: issue.owner,
        horizon: "quarterly",
        year: meetingDate.getFullYear(),
        quarter: scorecardQuarterFromDate(meetingDate),
      }).unwrap();
      await updateIssue({
        eventId,
        issueId: issue.id,
        occurrence_key: occurrenceKey,
        converted_rock_id: rock.id,
      }).unwrap();
      toast.success("Created gem from issue — mark issue solved when ready");
    } catch (err) {
      toast.error(apiError(err, "Failed to create gem"));
    } finally {
      setConvertingId(null);
    }
  }

  return (
    <div className="p-5 sm:p-6">
      <PanelHeader
        icon={Bug}
        title="Issue Solver"
        description="Clarify · Explore · Commit · about 60 minutes"
        className="mb-4"
      />

      <div className="space-y-3">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <h3 className="text-sm font-semibold tracking-tight text-foreground">
            Open issues
            <span className="ml-2 text-xs font-normal text-muted-foreground tabular-nums">
              {openCount}
            </span>
          </h3>
          <div className="flex items-center gap-2 flex-wrap">
            <OwnerMineFilter
              value={ownerFilter}
              onChange={setOwnerFilter}
              counts={ownerFilterCounts}
            />
            <label className="inline-flex items-center gap-2 text-xs text-muted-foreground cursor-pointer">
              <Checkbox
                checked={showSolved}
                onCheckedChange={(v) => setShowSolved(!!v)}
                className="border-muted-foreground/35 shadow-none"
              />
              Show solved & dropped
            </label>
          </div>
        </div>

        {visibleIssues.length === 0 ? (
          <EmptyState
            icon={Bug}
            title={ownerFilter === "all" ? "No open issues" : "No issues for this filter"}
            description={
              ownerFilter === "all"
                ? "Add a problem below, assign an owner, then move it through Clarify → Explore → Commit."
                : "Try All, or assign yourself as owner on an issue."
            }
          />
        ) : (
          <div className="space-y-2">
            {visibleIssues.map((issue) => {
              const isEditing = editingId === issue.id;
              const decipher = DECIPHER_OPTIONS.find((d) => d.value === issue.decipher_type);
              const canCreateTodo = issue.decipher_type === "task" && issue.status === "open" && !issue.converted_todo_id;
              const canCreateGem = issue.decipher_type === "rock" && issue.status === "open" && !issue.converted_rock_id;

              return (
                <div
                  key={issue.id}
                  className={cn(
                    "rounded-xl bg-background ring-1 ring-black/[0.05] dark:ring-white/[0.08] overflow-hidden",
                    issue.status === "solved" && "opacity-60",
                  )}
                >
                  <div className="px-3 py-2.5 space-y-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="inline-flex items-center rounded px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide bg-primary/10 text-primary shrink-0">
                        Issue
                      </span>

                      <div className="min-w-0 flex-1">
                        {isEditing ? (
                          <Input value={editDesc} onChange={(e) => setEditDesc(e.target.value)} className="h-8 rounded-lg" />
                        ) : (
                          <h4 className="text-sm font-semibold text-foreground truncate leading-snug">{issue.description}</h4>
                        )}
                      </div>

                      <div className="flex items-center gap-0.5 shrink-0">
                        {isEditing ? (
                          <>
                            <Button size="sm" className="h-7 rounded-md text-xs" onClick={() => saveEdit(issue)}>Save</Button>
                            <Button size="sm" variant="ghost" className="h-7 rounded-md text-xs" onClick={() => setEditingId(null)}>Cancel</Button>
                          </>
                        ) : (
                          <>
                            {issue.converted_todo_id ? (
                              <Button size="sm" variant="outline" className="h-7 rounded-md text-xs hidden sm:inline-flex px-2" onClick={() => onNavigateAgenda?.("todo-review")}>
                                <ExternalLink className="h-3 w-3" />To-Do
                              </Button>
                            ) : null}
                            {issue.converted_rock_id ? (
                              <Button size="sm" variant="outline" className="h-7 rounded-md text-xs hidden sm:inline-flex px-2" onClick={() => onNavigateAgenda?.("rock-review")}>
                                <ExternalLink className="h-3 w-3" />Gem
                              </Button>
                            ) : null}
                            {isHost ? (
                              <Button size="icon" variant="ghost" className="h-7 w-7 text-muted-foreground" onClick={() => startEdit(issue)} title="Edit">
                                <Pencil className="h-3.5 w-3.5" />
                              </Button>
                            ) : null}
                            {isHost ? (
                              <Button size="icon" variant="ghost" className="h-7 w-7 text-muted-foreground hover:text-destructive" onClick={() => removeIssue(issue)} title="Delete">
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            ) : null}
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 text-xs text-muted-foreground">
                      {isEditing ? (
                        <Input value={editOwner} onChange={(e) => setEditOwner(e.target.value)} list="issue-owners" className="h-7 w-28 text-xs" placeholder="Owner" />
                      ) : (
                        <span className="inline-flex items-center gap-1.5 font-medium text-foreground/80">
                          <OwnerAvatar name={issue.owner} />
                          {issue.owner || "Unassigned"}
                        </span>
                      )}
                      <span className="text-border/80">·</span>
                      <span className="tabular-nums">{formatMeetingDate(issue.raised_occurrence_key)}</span>
                      <Select value={issue.status} onValueChange={(v) => setStatus(issue, v)}>
                        <SelectTrigger className="h-7 w-[92px] text-xs rounded-md"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          {Object.entries(ISSUE_STATUS_LABEL).map(([k, label]) => (
                            <SelectItem key={k} value={k}>{label}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>

                      <span className="hidden sm:inline w-px h-4 bg-border/60 mx-0.5" />

                      <div className="inline-flex rounded-md bg-muted/50 p-0.5" title="Discussion step">
                        {CEC_STAGES.map((s) => (
                          <button
                            key={s.value}
                            type="button"
                            title={s.hint}
                            onClick={() => setIdsStage(issue, s.value)}
                            className={cn(
                              "px-2 py-1 text-[11px] font-medium rounded transition-colors",
                              issue.ids_stage === s.value
                                ? "bg-background text-foreground shadow-sm ring-1 ring-black/[0.05]"
                                : "text-muted-foreground hover:text-foreground",
                            )}
                          >
                            {s.label}
                          </button>
                        ))}
                      </div>

                      <Select
                        value={issue.decipher_type || "none"}
                        onValueChange={(v) => setDecipher(issue, v === "none" ? null : v)}
                      >
                        <SelectTrigger className="h-7 w-[118px] text-xs rounded-md" title={decipher?.hint || "Classify"}>
                          <SelectValue placeholder="Classify" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">Not set</SelectItem>
                          {DECIPHER_OPTIONS.map((d) => (
                            <SelectItem key={d.value} value={d.value}>{d.label}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>

                      {canCreateTodo ? (
                        <Button size="sm" variant="secondary" className="h-7 text-xs px-2" disabled={convertingId === issue.id} onClick={() => convertToTodo(issue)}>
                          Create To-Do
                        </Button>
                      ) : null}
                      {canCreateGem ? (
                        <Button size="sm" variant="secondary" className="h-7 text-xs px-2" disabled={convertingId === issue.id} onClick={() => convertToRock(issue)}>
                          Create Gem
                        </Button>
                      ) : null}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <datalist id="issue-owners">
          {ownerOptions.map((name) => <option key={name} value={name} />)}
        </datalist>

        <div className="rounded-xl bg-muted/25 p-3 sm:p-4 space-y-3">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Add an issue
          </div>
          <div className="grid grid-cols-1 md:grid-cols-[2fr_1fr_140px_auto] gap-2.5">
            <Input
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              placeholder="What's the issue?"
              className="h-11 rounded-xl"
              onKeyDown={(e) => { if (e.key === "Enter") addIssue(); }}
            />
            <Input
              value={newOwner}
              onChange={(e) => setNewOwner(e.target.value)}
              placeholder="Owner"
              list="issue-owners"
              className="h-11 rounded-xl"
            />
            <Select value={newDecipher || "none"} onValueChange={(v) => setNewDecipher(v === "none" ? "" : v)}>
              <SelectTrigger className="h-11 rounded-xl"><SelectValue placeholder="Classify" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Classify later</SelectItem>
                {DECIPHER_OPTIONS.map((d) => (
                  <SelectItem key={d.value} value={d.value}>{d.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button className="h-11 rounded-xl px-5 font-semibold" onClick={addIssue} disabled={adding}>
              <Plus className="h-4 w-4" />Add
            </Button>
          </div>
          <p className="text-[11px] text-muted-foreground leading-relaxed">
            Work issues with Clarify → Explore → Commit. Classify as Issue, To-Do, or Gem when ready — then create the To-Do or Gem from the card.
          </p>
        </div>
      </div>
    </div>
  );
}

function participantIdentity(user) {
  if (!user) return null;
  return user.email || user.ghl_id || user.name || null;
}

function findRatingForParticipant(ratings, user) {
  if (!user || !ratings?.length) return null;
  const keys = [user.ghl_id, user.email, user.name].filter(Boolean).map(String);
  const nameLower = user.name?.trim().toLowerCase();
  const emailLower = user.email?.trim().toLowerCase();
  return ratings.find((r) => {
    if (keys.includes(String(r.rater_identity))) return true;
    const rn = r.rater_name?.trim().toLowerCase();
    if (nameLower && rn === nameLower) return true;
    if (emailLower && String(r.rater_identity).toLowerCase() === emailLower) return true;
    return false;
  }) || null;
}

function ratingTone(score) {
  if (score == null) return "How was this meeting?";
  const r = Math.round(Number(score));
  if (r >= 9) return "Excellent";
  if (r >= 7) return "Great";
  if (r >= 5) return "Solid";
  if (r >= 3) return "Needs improvement";
  return "Needs work";
}

function initialsFromName(name) {
  const parts = String(name || "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

/** Interactive / display star rating on Perfect 10 scale (1–10). */
function StarRating({
  value = 0,
  onChange,
  size = "md",
  readOnly = false,
  className,
}) {
  const [hover, setHover] = useState(0);
  const display = hover || value || 0;
  const iconClass = {
    xs: "h-3 w-3",
    sm: "h-4 w-4",
    md: "h-7 w-7 sm:h-8 sm:w-8",
    lg: "h-9 w-9 sm:h-10 sm:w-10",
  }[size] || "h-7 w-7";

  return (
    <div
      className={cn("inline-flex items-center gap-0.5", className)}
      onMouseLeave={() => !readOnly && setHover(0)}
      role={readOnly ? "img" : "radiogroup"}
      aria-label={readOnly ? `Rating ${value} out of 10` : "Rate from 1 to 10 stars"}
    >
      {Array.from({ length: 10 }, (_, i) => {
        const n = i + 1;
        const filled = n <= display;
        const star = (
          <Star
            className={cn(
              iconClass,
              "transition-colors duration-150",
              filled
                ? "fill-amber-400 text-amber-400 drop-shadow-[0_1px_1px_rgba(180,120,20,0.25)]"
                : "fill-transparent text-muted-foreground/35",
            )}
            strokeWidth={filled ? 0 : 1.5}
          />
        );
        if (readOnly) {
          return (
            <span key={n} className="inline-flex" aria-hidden>
              {star}
            </span>
          );
        }
        return (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={value === n}
            aria-label={`${n} out of 10`}
            onMouseEnter={() => setHover(n)}
            onFocus={() => setHover(n)}
            onBlur={() => setHover(0)}
            onClick={() => onChange?.(n)}
            className={cn(
              "rounded-md p-0.5 outline-none transition-transform hover:scale-110 focus-visible:ring-2 focus-visible:ring-amber-400/50",
              value === n && "scale-110",
            )}
          >
            {star}
          </button>
        );
      })}
    </div>
  );
}

function ConcludePanel({ eventId, occurrenceKey, ratings, ratingsHistory = [], isHost = false, attendeeIds = [], users = [] }) {
  const [selfName, setSelfName] = useState("");
  const [selfKey, setSelfKey] = useState("");
  const [nameDraft, setNameDraft] = useState("");
  const [selectedKey, setSelectedKey] = useState("");
  const [pendingRating, setPendingRating] = useState(null);
  const [reasonDraft, setReasonDraft] = useState("");
  const [upsertRating] = useUpsertLevel10RatingMutation();

  useEffect(() => {
    const id = getIdentity();
    if (id?.name) {
      const key = id.email || id.name;
      setSelfName(id.name);
      setSelfKey(key);
      setSelectedKey((prev) => prev || key);
    }
  }, []);

  const participants = useMemo(() => {
    const list = [];
    const seen = new Set();

    if (selfKey && selfName) {
      list.push({ key: selfKey, name: selfName, isSelf: true });
      seen.add(String(selfKey).toLowerCase());
      seen.add(String(selfName).toLowerCase());
    }

    if (isHost) {
      for (const id of attendeeIds) {
        const user = users.find((u) => String(u.ghl_id) === String(id));
        const name = user?.name || user?.email || String(id);
        const key = participantIdentity(user) || String(id);
        const dedupe = [key, name, user?.email, user?.ghl_id].filter(Boolean).map((v) => String(v).toLowerCase());
        if (dedupe.some((d) => seen.has(d))) continue;
        seen.add(String(key).toLowerCase());
        seen.add(String(name).toLowerCase());
        list.push({ key, name, isSelf: false, user });
      }
    }

    return list;
  }, [selfKey, selfName, isHost, attendeeIds, users]);

  const selected = useMemo(() => {
    if (!selectedKey) return participants[0] || null;
    return participants.find((p) => p.key === selectedKey) || participants[0] || null;
  }, [participants, selectedKey]);

  const selectedRating = useMemo(() => {
    if (!selected) return null;
    if (selected.user) return findRatingForParticipant(ratings, selected.user);
    return ratings.find((r) => r.rater_identity === selected.key)
      || ratings.find((r) => r.rater_name?.trim().toLowerCase() === selected.name?.trim().toLowerCase())
      || null;
  }, [ratings, selected]);

  const avg = useMemo(() => {
    if (ratings.length === 0) return null;
    const sum = ratings.reduce((a, r) => a + r.rating, 0);
    return Math.round((sum / ratings.length) * 10) / 10;
  }, [ratings]);

  const sortedRatings = useMemo(
    () => [...ratings].sort((a, b) => a.created_at.localeCompare(b.created_at)),
    [ratings],
  );

  const trendPoints = useMemo(
    () => buildRatingTrendPoints(ratingsHistory),
    [ratingsHistory],
  );

  const maxTrendAvg = useMemo(
    () => Math.max(1, ...trendPoints.map((p) => p.avg)),
    [trendPoints],
  );

  async function submitRating(value, reason) {
    if (!selected) {
      toast.error("Please enter your name first");
      return;
    }
    const trimmedReason = reason.trim();
    if (!trimmedReason) {
      toast.error("Please tell us why you gave this rating");
      return;
    }
    const name = selected.name.trim();
    const key = selected.key || name;
    if (selected.isSelf) {
      const existing = getIdentity();
      if (!existing || existing.name !== name) {
        setIdentity({ name, email: existing?.email });
      }
    }
    try {
      await upsertRating({
        eventId,
        occurrence_key: occurrenceKey,
        rater_identity: key,
        rater_name: name,
        rating: value,
        reason: trimmedReason,
      }).unwrap();
      setPendingRating(null);
      setReasonDraft("");
      toast.success(selected.isSelf ? "Thanks for your review!" : `Rating saved for ${name}`);
    } catch (err) {
      toast.error(apiError(err, "Failed to submit rating"));
    }
  }

  function openRatingDialog(value) {
    setPendingRating(value);
    setReasonDraft(selectedRating?.reason || "");
  }

  function closeRatingDialog() {
    setPendingRating(null);
    setReasonDraft("");
  }

  function saveName() {
    const n = nameDraft.trim();
    if (!n) return;
    setIdentity({ name: n });
    setSelfName(n);
    setSelfKey(n);
    setSelectedKey(n);
    setNameDraft("");
  }

  const ratingForOther = selected && !selected.isSelf;

  return (
    <div className="p-6 sm:p-8">
      <PanelHeader
        icon={Flag}
        title="Conclude"
        description="Leave a quick review, then cascade messaging · about 5 minutes"
      />

      {/* Score summary */}
      <div className={cn(l10Surface, "p-6 sm:p-8")}>
        <div className="flex flex-col items-center text-center gap-3">
          {avg != null ? (
            <>
              <div className="flex items-end gap-2 leading-none">
                <span className="text-5xl sm:text-6xl font-bold tracking-tight text-foreground tabular-nums">
                  {avg.toFixed(1)}
                </span>
                <span className="pb-1.5 text-base text-muted-foreground">/ 10</span>
              </div>
              <StarRating value={Math.round(avg)} readOnly size="md" />
              <p className="text-sm font-medium text-foreground">{ratingTone(avg)}</p>
              <p className="text-xs text-muted-foreground">
                Based on {ratings.length} {ratings.length === 1 ? "review" : "reviews"}
              </p>
            </>
          ) : (
            <>
              <div className="flex h-14 w-14 items-center justify-center rounded-full bg-amber-400/15 text-amber-500">
                <Star className="h-7 w-7 fill-amber-400 text-amber-400" strokeWidth={0} />
              </div>
              <div className="text-lg font-semibold text-foreground">No reviews yet</div>
              <p className="text-sm text-muted-foreground max-w-sm">
                Tap the stars below to rate this meeting — just like a product review.
              </p>
            </>
          )}
        </div>

        <div className="mt-8 mx-auto max-w-xl border-t border-border/50 pt-7">
          {!selfName ? (
            <div className="space-y-3">
              <p className="text-sm font-medium text-center text-foreground">What&apos;s your name?</p>
              <div className="flex gap-2">
                <Input
                  value={nameDraft}
                  onChange={(e) => setNameDraft(e.target.value)}
                  placeholder="Enter your name to leave a review"
                  className="h-11 rounded-xl"
                  onKeyDown={(e) => { if (e.key === "Enter") saveName(); }}
                />
                <Button className={l10PrimaryBtn} onClick={saveName}>Continue</Button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {isHost && participants.length > 1 ? (
                <div className="space-y-1.5 max-w-sm mx-auto">
                  <div className="text-xs font-medium text-muted-foreground text-center">Reviewing as</div>
                  <Select value={selected?.key || ""} onValueChange={setSelectedKey}>
                    <SelectTrigger className="w-full h-11 rounded-xl">
                      <SelectValue placeholder="Select participant" />
                    </SelectTrigger>
                    <SelectContent>
                      {participants.map((p) => (
                        <SelectItem key={p.key} value={p.key}>
                          {p.name}{p.isSelf ? " (you)" : ""}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground text-center">
                  Reviewing as <span className="font-medium text-foreground">{selfName}</span>
                  {" · "}
                  <button
                    type="button"
                    className="underline underline-offset-2 hover:text-foreground"
                    onClick={() => { setSelfName(""); setSelfKey(""); setSelectedKey(""); }}
                  >
                    change
                  </button>
                </p>
              )}

              <div className="flex flex-col items-center gap-2">
                <p className="text-sm font-semibold text-foreground">
                  {selectedRating ? "Update your rating" : "Tap a star to rate"}
                </p>
                <StarRating
                  value={selectedRating?.rating || 0}
                  onChange={openRatingDialog}
                  size="lg"
                />
                <div className="flex w-full max-w-md justify-between text-[11px] text-muted-foreground px-1">
                  <span>Needs work</span>
                  <span>Excellent</span>
                </div>
                {selectedRating ? (
                  <p className="text-xs text-muted-foreground">
                    Your score: <span className="font-semibold text-foreground">{selectedRating.rating}/10</span>
                    {" · "}
                    {ratingTone(selectedRating.rating)}
                  </p>
                ) : null}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Reviews */}
      <div className="mt-6">
        <div className="flex items-baseline justify-between gap-3 mb-3 px-0.5">
          <h3 className="text-sm font-semibold text-foreground">Reviews</h3>
          {sortedRatings.length > 0 ? (
            <span className="text-xs text-muted-foreground tabular-nums">{sortedRatings.length}</span>
          ) : null}
        </div>

        {sortedRatings.length === 0 ? (
          <div className={cn(l10Surface, "p-8")}>
            <EmptyState
              icon={Star}
              title="Waiting for the first review"
              description="When someone rates this meeting, their stars and note will show up here."
            />
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {sortedRatings.map((r) => (
              <article
                key={r.id}
                className={cn(l10Inset, "bg-card p-4 sm:p-5 flex gap-3 items-start")}
              >
                <div
                  className="shrink-0 h-10 w-10 rounded-full bg-amber-400/15 text-amber-800 dark:text-amber-200 flex items-center justify-center text-xs font-bold"
                  aria-hidden
                >
                  {initialsFromName(r.rater_name)}
                </div>
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="text-sm font-semibold text-foreground truncate">{r.rater_name}</span>
                    <span className="text-xs text-muted-foreground tabular-nums">{r.rating}/10</span>
                  </div>
                  <StarRating value={r.rating} readOnly size="sm" />
                  {r.reason ? (
                    <p className="text-sm text-muted-foreground leading-relaxed pt-0.5">
                      &ldquo;{r.reason}&rdquo;
                    </p>
                  ) : null}
                </div>
              </article>
            ))}
          </div>
        )}
      </div>

      {trendPoints.length > 0 ? (
        <div className={cn(l10Surface, "mt-6 p-4 sm:p-5")}>
          <SectionLabel>Meeting score trend</SectionLabel>
          <div className="space-y-3 mt-1">
            {trendPoints.map((p) => {
              const isCurrent = p.key === occurrenceKey || sameScorecardDay(p.key, occurrenceKey);
              return (
                <div
                  key={p.key}
                  className={cn(
                    "flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 rounded-xl px-3 py-2.5",
                    isCurrent && "bg-amber-400/10",
                  )}
                >
                  <div className="sm:w-36 shrink-0 flex items-center gap-2">
                    <span className={cn("text-sm", isCurrent ? "font-semibold text-foreground" : "text-muted-foreground")}>
                      {p.label}
                    </span>
                    {isCurrent ? (
                      <span className="text-[10px] font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-300">
                        Now
                      </span>
                    ) : null}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <StarRating value={Math.round(p.avg)} readOnly size="xs" />
                    <span className="text-sm font-semibold tabular-nums w-8">{p.avg.toFixed(1)}</span>
                  </div>
                  <div className="flex-1 h-2 rounded-full bg-muted overflow-hidden min-w-[80px]">
                    <div
                      className={cn("h-full rounded-full", isCurrent ? "bg-amber-400" : "bg-amber-400/55")}
                      style={{ width: `${(p.avg / maxTrendAvg) * 100}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}

      <Dialog open={pendingRating !== null} onOpenChange={(open) => { if (!open) closeRatingDialog(); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {ratingForOther ? `Review for ${selected?.name}` : "Write a short review"}
            </DialogTitle>
            <DialogDescription>
              {ratingForOther
                ? `Save the score and a note on behalf of ${selected?.name}.`
                : "A sentence or two helps the team improve the next meeting."}
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col items-center gap-2 py-1">
            <StarRating value={pendingRating || 0} readOnly size="md" />
            <p className="text-sm font-medium text-foreground">
              {pendingRating}/10 · {ratingTone(pendingRating)}
            </p>
          </div>
          <Textarea
            value={reasonDraft}
            onChange={(e) => setReasonDraft(e.target.value)}
            placeholder={ratingForOther ? `What should we know about ${selected?.name}'s rating?` : "What went well? What could be better?"}
            rows={4}
            autoFocus
          />
          <DialogFooter>
            <Button variant="outline" onClick={closeRatingDialog}>Cancel</Button>
            <Button onClick={() => submitRating(pendingRating, reasonDraft)}>
              {ratingForOther ? "Save review" : "Submit review"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}