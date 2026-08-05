import { useMemo, useState, Fragment } from "react";
import { Plus, Pencil, Trash2, Calendar, Megaphone, ParkingCircle, Gem, MoreHorizontal, ChevronDown, ChevronRight, ListChecks } from "lucide-react";
import { toast } from "sonner";
import {
  useCreateLevel10RockMutation,
  useUpdateLevel10RockMutation,
  useDeleteLevel10RockMutation,
  useUpsertLevel10RockStatusMutation,
  useCreateLevel10RockNoteMutation,
  useDeleteLevel10RockNoteMutation,
  useCreateLevel10RockSubtaskMutation,
  useUpdateLevel10RockSubtaskMutation,
  useDeleteLevel10RockSubtaskMutation,
  useCreateLevel10HeadlineMutation,
} from "@/api/level10Api.js";
import { getIdentity } from "@/utils/session.js";
import {
  buildScorecardWeekColumns,
  filterScorecardColumnsByRange,
  occurrenceInScorecardWeek,
  parseOccurrenceDate,
  sameScorecardDay,
  scorecardQuarterFromDate,
  scorecardYearOptions,
  scorecardRangeLabel,
} from "@/utils/level10.js";
import { Button } from "@/components/ui/Button.jsx";
import { Input } from "@/components/ui/Input.jsx";
import { Textarea } from "@/components/ui/Textarea.jsx";
import { Checkbox } from "@/components/ui/Checkbox.jsx";
import { DatePicker } from "@/components/ui/DatePicker.jsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/Select.jsx";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/Popover.jsx";
import {
  PanelHeader,
  EmptyState,
  SectionLabel,
  OwnerAvatar,
  OwnerMineFilter,
  ownerMatchesMine,
  l10Surface,
  l10Inset,
  l10PrimaryBtn,
} from "@/components/level10/level10Ui.jsx";
import { cn } from "@/utils/cn.js";

const STATUS_OPTIONS = [
  { value: "not_set", label: "Not set", tone: "bg-muted-foreground/25" },
  { value: "on_track", label: "On track", tone: "bg-emerald-500" },
  { value: "off_track", label: "Off track", tone: "bg-destructive" },
  { value: "complete", label: "Done", tone: "bg-primary" },
  { value: "not_done", label: "Not done", tone: "bg-slate-400" },
  { value: "cancelled", label: "Cancelled", tone: "bg-violet-500" },
];

function statusMeta(status) {
  return STATUS_OPTIONS.find((o) => o.value === status) || STATUS_OPTIONS[0];
}

const HORIZON_OPTIONS = [
  { value: "quarterly", label: "Quarterly" },
  { value: "yearly", label: "Yearly" },
];

const SORT_OPTIONS = [
  { value: "default", label: "Default order" },
  { value: "due_asc", label: "Due date ↑" },
  { value: "due_desc", label: "Due date ↓" },
];

function WeekRangeSelectItems() {
  return (
    <>
      <SelectItem value="1">Q1 weeks</SelectItem>
      <SelectItem value="2">Q2 weeks</SelectItem>
      <SelectItem value="3">Q3 weeks</SelectItem>
      <SelectItem value="4">Q4 weeks</SelectItem>
      <SelectItem value="rolling12">Rolling 12 weeks</SelectItem>
      <SelectItem value="rolling13">Rolling 13 weeks</SelectItem>
      <SelectItem value="custom">Custom range</SelectItem>
      <SelectItem value="year">Weeks 1–52</SelectItem>
    </>
  );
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

function gemDueInputValue(dueDate) {
  if (!dueDate) return "";
  return dueDate.slice(0, 10);
}

function formatGemDueDate(dueDate) {
  if (!dueDate) return null;
  const d = new Date(`${dueDate.slice(0, 10)}T12:00:00`);
  return Number.isNaN(d.getTime()) ? dueDate : d.toLocaleDateString();
}

function authorInitials(name) {
  const parts = (name || "?").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function formatNoteTimestamp(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const now = new Date();
  const diffMs = now.getTime() - d.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  if (diffMins < 1) return "Just now";
  if (diffMins < 60) return `${diffMins}m ago`;
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  return d.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: d.getFullYear() !== now.getFullYear() ? "numeric" : undefined,
  });
}

function statusForColumn(statusMap, colKey, colDate) {
  if (!statusMap) return "not_set";
  if (statusMap.has(colKey)) return statusMap.get(colKey);
  let best = null;
  let bestTime = -1;
  for (const [key, st] of statusMap.entries()) {
    const match =
      sameScorecardDay(key, colKey)
      || (colDate && occurrenceInScorecardWeek(key, colDate));
    if (!match) continue;
    const d = parseOccurrenceDate(key);
    const t = d ? d.getTime() : 0;
    if (t >= bestTime) {
      best = st;
      bestTime = t;
    }
  }
  return best ?? "not_set";
}

function StatusCell({ status, isCurrent, onSelect, title }) {
  const [open, setOpen] = useState(false);
  const meta = statusMeta(status);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          title={`${title} · ${meta.label} — click to choose`}
          className={cn(
            "mx-auto flex h-7 w-7 items-center justify-center rounded-full transition",
            "hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            isCurrent && "ring-2 ring-primary/50 ring-offset-2 ring-offset-background",
          )}
        >
          <span className={cn("h-2.5 w-2.5 rounded-full", meta.tone)} />
          <span className="sr-only">{meta.label}</span>
        </button>
      </PopoverTrigger>
      <PopoverContent align="center" className="w-44 p-1.5" sideOffset={6}>
        <div className="px-2 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          {title}
        </div>
        <div className="space-y-0.5">
          {STATUS_OPTIONS.map((opt) => {
            const selected = opt.value === status;
            return (
              <button
                key={opt.value}
                type="button"
                className={cn(
                  "w-full flex items-center gap-2 rounded-md px-2 py-1.5 text-sm text-left transition",
                  selected ? "bg-muted font-medium" : "hover:bg-muted/70",
                )}
                onClick={() => {
                  setOpen(false);
                  if (opt.value !== status) onSelect?.(opt.value);
                }}
              >
                <span className={cn("h-2.5 w-2.5 rounded-full shrink-0", opt.tone)} />
                <span className="flex-1">{opt.label}</span>
                {selected ? <span className="text-[10px] text-muted-foreground">Now</span> : null}
              </button>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}

function GemNotesSection({
  rockId,
  notes,
  eventId,
  occurrenceKey,
  session,
  identityKey,
  isHost,
}) {
  const [composing, setComposing] = useState(false);
  const [body, setBody] = useState("");
  const [saving, setSaving] = useState(false);
  const [createNote] = useCreateLevel10RockNoteMutation();
  const [deleteNote] = useDeleteLevel10RockNoteMutation();

  const authorName = session.name || getIdentity()?.name || "";
  const authorIdentity = identityKey || getIdentity()?.email || getIdentity()?.name || authorName;

  function canDeleteNote(note) {
    if (identityKey && note.author_identity && note.author_identity === identityKey) return true;
    if (session.name && note.author_name === session.name) return true;
    if (getIdentity()?.name && note.author_name === getIdentity().name) return true;
    return isHost;
  }

  async function submitNote() {
    const text = body.trim();
    if (!text) return toast.error("Please enter a note");
    if (!authorName.trim()) return toast.error("Please sign in or set your name to add a note");
    setSaving(true);
    try {
      await createNote({
        eventId,
        rockId,
        occurrence_key: occurrenceKey,
        author_name: authorName.trim(),
        author_identity: authorIdentity,
        body: text,
      }).unwrap();
      setBody("");
      setComposing(false);
    } catch (err) {
      toast.error(apiError(err, "Failed to add note"));
    } finally {
      setSaving(false);
    }
  }

  async function removeNote(note) {
    if (!confirm("Delete this note?")) return;
    try {
      await deleteNote({
        eventId,
        rockId,
        noteId: note.id,
        occurrence_key: occurrenceKey,
      }).unwrap();
    } catch (err) {
      toast.error(apiError(err, "Failed to delete note"));
    }
  }

  return (
    <div className="border-t bg-muted/15 px-4 py-3">
      {notes.length > 0 ? (
        <div className="space-y-3 mb-3">
          {notes.map((note) => (
            <div key={note.id} className="flex gap-3 group">
              <div
                className="h-8 w-8 shrink-0 rounded-full bg-muted text-muted-foreground text-xs font-semibold flex items-center justify-center"
                aria-hidden
              >
                {authorInitials(note.author_name)}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm font-medium text-foreground">{note.author_name}</span>
                  <span className="text-xs text-muted-foreground">{formatNoteTimestamp(note.created_at)}</span>
                  {canDeleteNote(note) ? (
                    <button
                      type="button"
                      onClick={() => removeNote(note)}
                      className="opacity-0 group-hover:opacity-100 text-xs text-muted-foreground hover:text-destructive transition"
                    >
                      Delete
                    </button>
                  ) : null}
                </div>
                <p className="mt-0.5 text-sm text-foreground/90 whitespace-pre-wrap leading-relaxed">{note.body}</p>
              </div>
            </div>
          ))}
        </div>
      ) : null}

      {composing ? (
        <div className="rounded-md border bg-card p-3 space-y-2">
          <div className="text-xs text-muted-foreground">
            Adding note as <span className="font-medium text-foreground">{authorName || "—"}</span>
          </div>
          <Textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Add context, blockers, or progress updates…"
            rows={3}
            autoFocus
          />
          <div className="flex items-center justify-end gap-2">
            <Button
              size="sm"
              variant="ghost"
              onClick={() => { setComposing(false); setBody(""); }}
              disabled={saving}
            >
              Cancel
            </Button>
            <Button size="sm" onClick={submitNote} disabled={saving}>
              Add note
            </Button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setComposing(true)}
          className="text-sm text-muted-foreground hover:text-foreground transition inline-flex items-center gap-1.5"
        >
          <Plus className="h-3.5 w-3.5" />
          Add a note
        </button>
      )}
    </div>
  );
}

function GemSubtasksSection({ rockId, subtasks, eventId, occurrenceKey }) {
  const [text, setText] = useState("");
  const [saving, setSaving] = useState(false);
  const [createSubtask] = useCreateLevel10RockSubtaskMutation();
  const [updateSubtask] = useUpdateLevel10RockSubtaskMutation();
  const [deleteSubtask] = useDeleteLevel10RockSubtaskMutation();

  const items = subtasks.filter((s) => s.rock_id === rockId);
  const doneCount = items.filter((s) => s.is_done).length;
  const total = items.length;
  const pct = total ? Math.round((doneCount / total) * 100) : 0;

  async function addSubtask() {
    const title = text.trim();
    if (!title) return toast.error("Subtask title is required");
    setSaving(true);
    try {
      await createSubtask({
        eventId,
        rockId,
        occurrence_key: occurrenceKey,
        title,
        sort_order: items.length,
      }).unwrap();
      setText("");
    } catch (err) {
      toast.error(apiError(err, "Failed to add subtask"));
    } finally {
      setSaving(false);
    }
  }

  async function toggleSubtask(st) {
    try {
      await updateSubtask({
        eventId,
        rockId,
        subtaskId: st.id,
        occurrence_key: occurrenceKey,
        is_done: !st.is_done,
      }).unwrap();
    } catch (err) {
      toast.error(apiError(err, "Failed to update subtask"));
    }
  }

  async function removeSubtask(st) {
    try {
      await deleteSubtask({
        eventId,
        rockId,
        subtaskId: st.id,
        occurrence_key: occurrenceKey,
      }).unwrap();
    } catch (err) {
      toast.error(apiError(err, "Failed to delete subtask"));
    }
  }

  return (
    <div className="flex-1 min-w-0 border-t md:border-t-0 md:border-l bg-muted/10 px-4 py-3.5 space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            <ListChecks className="h-3.5 w-3.5" />
            Subtasks
          </div>
          <p className="text-[11px] text-muted-foreground mt-0.5">
            Break this gem into smaller steps the team can check off.
          </p>
        </div>
        {total > 0 ? (
          <div className="text-right shrink-0">
            <div className="text-xs font-semibold tabular-nums text-foreground">
              {doneCount}/{total}
            </div>
            <div className="text-[10px] text-muted-foreground">done</div>
          </div>
        ) : null}
      </div>

      {total > 0 ? (
        <div className="h-1.5 rounded-full bg-muted overflow-hidden">
          <div
            className={cn("h-full rounded-full transition-all", pct === 100 ? "bg-emerald-500" : "bg-primary")}
            style={{ width: `${pct}%` }}
          />
        </div>
      ) : null}

      {items.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border/70 bg-background/60 px-3 py-3">
          <p className="text-sm text-muted-foreground mb-2">No steps yet — add the first one.</p>
          <div className="flex gap-2">
            <Input
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="e.g. Draft proposal"
              className="h-9"
              autoFocus
              onKeyDown={(e) => { if (e.key === "Enter") addSubtask(); }}
            />
            <Button size="sm" className="h-9 shrink-0" onClick={addSubtask} disabled={saving}>
              <Plus className="h-3.5 w-3.5 mr-1" />
              Add
            </Button>
          </div>
        </div>
      ) : (
        <>
          <ul className="space-y-1">
            {items.map((st) => (
              <li
                key={st.id}
                className={cn(
                  "flex items-center gap-2.5 group rounded-lg px-2 py-1.5 transition-colors",
                  st.is_done ? "bg-muted/40" : "hover:bg-background/80",
                )}
              >
                <Checkbox checked={!!st.is_done} onCheckedChange={() => toggleSubtask(st)} />
                <span className={cn("flex-1 text-sm min-w-0", st.is_done && "line-through text-muted-foreground")}>
                  {st.title}
                </span>
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-7 w-7 opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-destructive"
                  onClick={() => removeSubtask(st)}
                  title="Remove subtask"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </li>
            ))}
          </ul>
          <div className="flex gap-2 pt-0.5">
            <Input
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Add another step…"
              className="h-9"
              onKeyDown={(e) => { if (e.key === "Enter") addSubtask(); }}
            />
            <Button size="sm" className="h-9 shrink-0" onClick={addSubtask} disabled={saving}>
              <Plus className="h-3.5 w-3.5" />
            </Button>
          </div>
        </>
      )}
    </div>
  );
}

export function GemReviewPanel({
  eventId,
  event,
  occurrenceKey,
  rocks,
  statuses,
  rockNotes,
  rockSubtasks = [],
  isHost,
  users,
  session,
  identityKey,
  mineNames = [],
}) {
  const meetingDate = useMemo(
    () => parseOccurrenceDate(occurrenceKey) || new Date(),
    [occurrenceKey],
  );
  const meetingYear = meetingDate.getFullYear();
  const meetingQuarter = scorecardQuarterFromDate(meetingDate);

  const [horizonFilter, setHorizonFilter] = useState("all");
  const [listMode, setListMode] = useState("active");
  const [ownerFilter, setOwnerFilter] = useState("all");
  const [viewYear, setViewYear] = useState(meetingYear);
  const [weekRange, setWeekRange] = useState(String(meetingQuarter));
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");
  const [sortBy, setSortBy] = useState("default");
  const [expandedId, setExpandedId] = useState(null);

  const [newDesc, setNewDesc] = useState("");
  const [newOwner, setNewOwner] = useState("");
  const [newDueDate, setNewDueDate] = useState("");
  const [newHorizon, setNewHorizon] = useState("quarterly");
  const [newYear, setNewYear] = useState(meetingYear);
  const [newQuarter, setNewQuarter] = useState(meetingQuarter);
  const [newParked, setNewParked] = useState(false);
  const [adding, setAdding] = useState(false);

  const [editingId, setEditingId] = useState(null);
  const [editDesc, setEditDesc] = useState("");
  const [editOwner, setEditOwner] = useState("");
  const [editDueDate, setEditDueDate] = useState("");
  const [editHorizon, setEditHorizon] = useState("quarterly");
  const [editYear, setEditYear] = useState(meetingYear);
  const [editQuarter, setEditQuarter] = useState(meetingQuarter);

  const [createRock] = useCreateLevel10RockMutation();
  const [updateRock] = useUpdateLevel10RockMutation();
  const [deleteRockMut] = useDeleteLevel10RockMutation();
  const [upsertRockStatus] = useUpsertLevel10RockStatusMutation();
  const [createHeadline] = useCreateLevel10HeadlineMutation();

  const yearOptions = useMemo(
    () => scorecardYearOptions(event, statuses),
    [event, statuses],
  );

  const yearWeekColumns = useMemo(
    // Daily meetings still show real weeks (W1…Wn), not one column per day.
    () => buildScorecardWeekColumns(event, viewYear, statuses, { forceWeekly: true }),
    [event, viewYear, statuses],
  );

  const visibleColumns = useMemo(() => {
    if (weekRange === "year") {
      return yearWeekColumns.map((col, i) => ({
        ...col,
        weekNum: i + 1,
        weekLabel: `W${i + 1}`,
      }));
    }

    let sourceColumns = yearWeekColumns;
    if (weekRange === "custom" && customFrom && customTo) {
      const fromYear = new Date(customFrom).getFullYear();
      const toYear = new Date(customTo).getFullYear();
      if (fromYear !== viewYear || toYear !== viewYear) {
        const years = new Set();
        for (let y = fromYear; y <= toYear; y += 1) years.add(y);
        sourceColumns = [...years]
          .sort((a, b) => a - b)
          .flatMap((y) => buildScorecardWeekColumns(event, y, statuses, { forceWeekly: true }));
        sourceColumns.sort((a, b) => a.date - b.date);
      }
    }

    const filterRange = ["rolling12", "rolling13", "custom"].includes(weekRange)
      ? weekRange
      : Number(weekRange);

    const filtered = filterScorecardColumnsByRange(sourceColumns, filterRange, {
      focusKey: occurrenceKey,
      fromDate: customFrom,
      toDate: customTo,
    });

    return filtered.map((col) => {
      const idx = sourceColumns.findIndex((c) => c.key === col.key);
      return {
        ...col,
        weekNum: idx >= 0 ? idx + 1 : 0,
        weekLabel: `W${idx >= 0 ? idx + 1 : "?"}`,
      };
    });
  }, [yearWeekColumns, weekRange, customFrom, customTo, viewYear, event, statuses, occurrenceKey]);

  const statusByRockOcc = useMemo(() => {
    const m = new Map();
    for (const s of statuses) {
      let inner = m.get(s.rock_id);
      if (!inner) {
        inner = new Map();
        m.set(s.rock_id, inner);
      }
      inner.set(s.occurrence_key, s.status);
    }
    return m;
  }, [statuses]);

  const notesByRock = useMemo(() => {
    const m = new Map();
    for (const n of rockNotes) {
      const list = m.get(n.rock_id) ?? [];
      list.push(n);
      m.set(n.rock_id, list);
    }
    return m;
  }, [rockNotes]);

  const subtasksByRock = useMemo(() => {
    const m = new Map();
    for (const s of rockSubtasks) {
      const list = m.get(s.rock_id) ?? [];
      list.push(s);
      m.set(s.rock_id, list);
    }
    return m;
  }, [rockSubtasks]);

  const [updateSubtaskQuick] = useUpdateLevel10RockSubtaskMutation();

  async function toggleSubtaskQuick(rockId, st) {
    try {
      await updateSubtaskQuick({
        eventId,
        rockId,
        subtaskId: st.id,
        occurrence_key: occurrenceKey,
        is_done: !st.is_done,
      }).unwrap();
    } catch (err) {
      toast.error(apiError(err, "Failed to update subtask"));
    }
  }

  const filteredRocks = useMemo(() => {
    const list = rocks.filter((r) => {
      const parked = !!r.parked;
      if (listMode === "parking" && !parked) return false;
      if (listMode === "active" && parked) return false;

      const horizon = r.horizon || "quarterly";
      if (horizonFilter !== "all" && horizon !== horizonFilter) return false;
      if (r.year != null && r.year !== viewYear) return false;
      const numericRange = !["year", "rolling12", "rolling13", "custom"].includes(weekRange);
      if (horizon === "quarterly" && numericRange && r.quarter != null) {
        if (r.quarter !== Number(weekRange)) return false;
      }
      if (ownerFilter === "mine" && !ownerMatchesMine(r.owner, mineNames)) return false;
      if (ownerFilter === "unassigned" && String(r.owner || "").trim()) return false;
      return true;
    });

    if (sortBy === "default") return list;

    const dueTs = (r) => {
      if (!r.due_date) return null;
      const d = new Date(`${String(r.due_date).slice(0, 10)}T12:00:00`);
      return Number.isNaN(d.getTime()) ? null : d.getTime();
    };

    return [...list].sort((a, b) => {
      const aTs = dueTs(a);
      const bTs = dueTs(b);
      if (aTs == null && bTs == null) return (a.sort_order ?? 0) - (b.sort_order ?? 0);
      if (aTs == null) return 1;
      if (bTs == null) return -1;
      return sortBy === "due_asc" ? aTs - bTs : bTs - aTs;
    });
  }, [rocks, horizonFilter, viewYear, weekRange, sortBy, listMode, ownerFilter, mineNames]);

  const ownerFilterCounts = useMemo(() => {
    const base = rocks.filter((r) => {
      const parked = !!r.parked;
      if (listMode === "parking" && !parked) return false;
      if (listMode === "active" && parked) return false;
      return true;
    });
    return {
      all: base.length,
      mine: base.filter((r) => ownerMatchesMine(r.owner, mineNames)).length,
      unassigned: base.filter((r) => !String(r.owner || "").trim()).length,
    };
  }, [rocks, listMode, mineNames]);

  async function toggleParked(r) {
    try {
      await updateRock({
        eventId,
        rockId: r.id,
        occurrence_key: occurrenceKey,
        parked: !r.parked,
      }).unwrap();
      toast.success(r.parked ? "Moved to active gems" : "Moved to parking lot");
    } catch (err) {
      toast.error(apiError(err, "Failed to update gem"));
    }
  }

  async function promoteToHeadline(r) {
    try {
      await createHeadline({
        eventId,
        occurrence_key: occurrenceKey,
        kind: "business",
        text: r.description,
      }).unwrap();
      toast.success("Promoted to headline");
    } catch (err) {
      toast.error(apiError(err, "Failed to promote to headline"));
    }
  }

  async function addGem() {
    const description = newDesc.trim();
    if (!description) return toast.error("Gem description is required");
    setAdding(true);
    try {
      await createRock({
        eventId,
        occurrence_key: occurrenceKey,
        description,
        owner: newOwner.trim() || null,
        due_date: newDueDate || null,
        horizon: newHorizon,
        year: newYear || meetingYear,
        quarter: newHorizon === "yearly" ? null : newQuarter,
        sort_order: rocks.length,
        parked: newParked,
      }).unwrap();
      setNewDesc("");
      setNewOwner("");
      setNewDueDate("");
      setNewParked(false);
      toast.success("Gem added");
    } catch (err) {
      toast.error(apiError(err, "Failed to add gem"));
    } finally {
      setAdding(false);
    }
  }

  async function setStatus(rock, occKey, status) {
    try {
      await upsertRockStatus({
        eventId,
        rockId: rock.id,
        occurrence_key: occKey,
        status,
      }).unwrap();
    } catch (err) {
      toast.error(apiError(err, "Failed to update gem status"));
    }
  }

  function startEdit(r) {
    setEditingId(r.id);
    setEditDesc(r.description);
    setEditOwner(r.owner || "");
    setEditDueDate(gemDueInputValue(r.due_date));
    setEditHorizon(r.horizon || "quarterly");
    setEditYear(r.year ?? meetingYear);
    setEditQuarter(r.quarter ?? meetingQuarter);
  }

  async function saveEdit(r) {
    if (!isHost) return toast.error("Only meeting hosts can edit gems");
    try {
      await updateRock({
        eventId,
        rockId: r.id,
        occurrence_key: occurrenceKey,
        description: editDesc.trim() || r.description,
        owner: editOwner.trim() || null,
        due_date: editDueDate || null,
        horizon: editHorizon,
        year: editYear || null,
        quarter: editHorizon === "yearly" ? null : editQuarter,
      }).unwrap();
      setEditingId(null);
      toast.success("Gem updated");
    } catch (err) {
      toast.error(apiError(err, "Failed to update gem"));
    }
  }

  async function deleteGem(r) {
    if (!isHost) return toast.error("Only meeting hosts can delete gems");
    if (!confirm(`Delete gem "${r.description}"? This removes it from all occurrences.`)) return;
    try {
      await deleteRockMut({ eventId, rockId: r.id, occurrence_key: occurrenceKey }).unwrap();
      toast.success("Gem deleted");
    } catch (err) {
      toast.error(apiError(err, "Failed to delete gem"));
    }
  }

  return (
    <div className="p-6 sm:p-8">
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <PanelHeader
          icon={Gem}
          title="Gem Review"
          description="Yearly & quarterly priorities · weeks 1–52 · 5 minutes"
          className="mb-0"
        />
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg bg-muted/50 p-0.5">
            {[
              { value: "active", label: "Active" },
              { value: "parking", label: "Parking lot" },
            ].map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setListMode(opt.value)}
                className={cn(
                  "px-3 py-1.5 text-xs font-medium rounded-md transition",
                  listMode === opt.value
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <OwnerMineFilter
            value={ownerFilter}
            onChange={setOwnerFilter}
            counts={ownerFilterCounts}
          />
          <div className="inline-flex rounded-lg bg-muted/50 p-0.5">
            {[
              { value: "all", label: "All" },
              { value: "quarterly", label: "Quarterly" },
              { value: "yearly", label: "Yearly" },
            ].map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setHorizonFilter(opt.value)}
                className={cn(
                  "px-3 py-1.5 text-xs font-medium rounded-md transition",
                  horizonFilter === opt.value
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <Select value={String(viewYear)} onValueChange={(v) => setViewYear(Number(v))}>
            <SelectTrigger className="h-9 w-[100px] rounded-lg">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {yearOptions.map((y) => (
                <SelectItem key={y} value={String(y)}>{y}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={weekRange} onValueChange={setWeekRange}>
            <SelectTrigger className="h-9 w-[150px] rounded-lg">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <WeekRangeSelectItems />
            </SelectContent>
          </Select>
          {weekRange === "custom" && (
            <>
              <DatePicker value={customFrom} onChange={setCustomFrom} placeholder="From" className="h-9 w-[130px]" />
              <DatePicker value={customTo} onChange={setCustomTo} placeholder="To" className="h-9 w-[130px]" />
            </>
          )}
          <Select value={sortBy} onValueChange={setSortBy}>
            <SelectTrigger className="h-9 w-[140px] rounded-lg">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SORT_OPTIONS.map((o) => (
                <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className={cn(l10Surface, "p-4 space-y-4")}>
        <SectionLabel>
          {horizonFilter === "yearly"
            ? "Yearly GEMs"
            : horizonFilter === "quarterly"
              ? "Quarterly GEMs"
              : "GEMs"}
          {weekRange === "year" ? ` · ${viewYear}` : ` · ${scorecardRangeLabel(weekRange, viewYear)}`}
        </SectionLabel>

        {filteredRocks.length === 0 ? (
          <EmptyState
            icon={Gem}
            title="No gems yet"
            description="Add a quarterly or yearly priority below to start tracking."
          />
        ) : (
          <div className={cn(l10Inset, "overflow-x-auto bg-card")}>
            <table className="w-full text-sm border-collapse min-w-[640px]">
              <thead>
                <tr className="border-b border-border/50 bg-muted/30 text-left text-xs uppercase tracking-wider text-muted-foreground">
                  <th className="sticky left-0 z-10 bg-muted/30 px-3 py-3 font-semibold min-w-[100px]">Who</th>
                  <th className="sticky left-[100px] z-10 bg-muted/30 px-3 py-3 font-semibold min-w-[220px]">Priority</th>
                  <th className="px-2 py-3 font-semibold text-center min-w-[56px]">Now</th>
                  {visibleColumns.map((col) => (
                    <th
                      key={col.key}
                      className={cn(
                        "px-1 py-3 font-semibold text-center text-muted-foreground",
                        occurrenceInScorecardWeek(occurrenceKey, col.date) && "text-foreground",
                      )}
                      title={col.date.toLocaleDateString()}
                    >
                      <div className="text-[10px] font-medium">{col.weekLabel}</div>
                      <div className="font-normal normal-case tracking-normal opacity-60 text-[10px]">{col.label}</div>
                    </th>
                  ))}
                  <th className="px-2 py-3 font-semibold w-12" />
                </tr>
              </thead>
              <tbody>
                {filteredRocks.map((r) => {
                  const map = statusByRockOcc.get(r.id);
                  const nowStatus = statusForColumn(map, occurrenceKey);
                  const isEditing = editingId === r.id;
                  const notes = notesByRock.get(r.id) ?? [];
                  const gemSubtasks = subtasksByRock.get(r.id) ?? [];
                  const subDone = gemSubtasks.filter((s) => s.is_done).length;
                  const subTotal = gemSubtasks.length;
                  const openPreview = gemSubtasks.filter((s) => !s.is_done).slice(0, 2);
                  const horizon = r.horizon || "quarterly";
                  const isExpanded = expandedId === r.id;

                  return (
                    <Fragment key={r.id}>
                      <tr className={cn(
                        "border-b border-border/40 last:border-0 hover:bg-muted/20",
                        isExpanded && "bg-muted/15",
                      )}>
                        <td className="sticky left-0 z-10 bg-card px-3 py-3 align-top font-medium whitespace-nowrap">
                          {isEditing ? (
                            <Input value={editOwner} onChange={(e) => setEditOwner(e.target.value)} placeholder="Owner" className="h-8" />
                          ) : (
                            <span className="inline-flex items-center gap-2">
                              <OwnerAvatar name={r.owner} />
                              <span className="truncate max-w-[7rem]">{r.owner || "—"}</span>
                            </span>
                          )}
                        </td>
                        <td className="sticky left-[100px] z-10 bg-card px-3 py-3 align-top">
                          {isEditing ? (
                            <div className="space-y-2">
                              <Input value={editDesc} onChange={(e) => setEditDesc(e.target.value)} placeholder="Gem description" />
                              <div className="grid grid-cols-3 gap-1.5">
                                <Select value={editHorizon} onValueChange={setEditHorizon}>
                                  <SelectTrigger className="h-8"><SelectValue /></SelectTrigger>
                                  <SelectContent>
                                    {HORIZON_OPTIONS.map((o) => (
                                      <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                                <Select value={String(editYear)} onValueChange={(v) => setEditYear(Number(v))}>
                                  <SelectTrigger className="h-8"><SelectValue /></SelectTrigger>
                                  <SelectContent>
                                    {yearOptions.map((y) => (
                                      <SelectItem key={y} value={String(y)}>{y}</SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                                {editHorizon === "quarterly" ? (
                                  <Select value={String(editQuarter)} onValueChange={(v) => setEditQuarter(Number(v))}>
                                    <SelectTrigger className="h-8"><SelectValue /></SelectTrigger>
                                    <SelectContent>
                                      {[1, 2, 3, 4].map((q) => (
                                        <SelectItem key={q} value={String(q)}>Q{q}</SelectItem>
                                      ))}
                                    </SelectContent>
                                  </Select>
                                ) : (
                                  <DatePicker
                                    value={editDueDate}
                                    onChange={setEditDueDate}
                                    placeholder="Due date"
                                    className="h-8"
                                  />
                                )}
                              </div>
                              {editHorizon === "quarterly" ? (
                                <DatePicker
                                  value={editDueDate}
                                  onChange={setEditDueDate}
                                  placeholder="Due date"
                                  className="h-8"
                                />
                              ) : null}
                            </div>
                          ) : (
                            <div className="space-y-2">
                              <div className="flex items-start gap-1.5">
                                <button
                                  type="button"
                                  className="mt-0.5 shrink-0 h-6 w-6 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted flex items-center justify-center"
                                  onClick={() => setExpandedId(isExpanded ? null : r.id)}
                                  aria-expanded={isExpanded}
                                  title={isExpanded ? "Hide details" : "Show notes & subtasks"}
                                >
                                  {isExpanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                                </button>
                                <div className="min-w-0 flex-1">
                                  <button
                                    type="button"
                                    className="text-left w-full font-medium leading-snug hover:text-primary"
                                    onClick={() => setExpandedId(isExpanded ? null : r.id)}
                                  >
                                    {r.description}
                                  </button>
                                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                                    <span className={cn(
                                      "text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded",
                                      horizon === "yearly"
                                        ? "bg-sky-500/15 text-sky-800 dark:text-sky-200"
                                        : "bg-muted text-muted-foreground",
                                    )}>
                                      {horizon === "yearly" ? "Yearly" : `Q${r.quarter ?? "—"}`}
                                    </span>
                                    {r.due_date ? (
                                      <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                                        <Calendar className="h-3 w-3" />
                                        {formatGemDueDate(r.due_date)}
                                      </span>
                                    ) : null}
                                    <button
                                      type="button"
                                      onClick={() => setExpandedId(isExpanded ? null : r.id)}
                                      className={cn(
                                        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium transition",
                                        subTotal > 0
                                          ? subDone === subTotal
                                            ? "bg-emerald-500/15 text-emerald-800 dark:text-emerald-200"
                                            : "bg-primary/10 text-primary hover:bg-primary/15"
                                          : "bg-muted text-muted-foreground hover:bg-muted/80 hover:text-foreground",
                                      )}
                                      title="Open subtasks"
                                    >
                                      <ListChecks className="h-3 w-3" />
                                      {subTotal > 0 ? `${subDone}/${subTotal} steps` : "Add steps"}
                                    </button>
                                    {notes.length > 0 ? (
                                      <button
                                        type="button"
                                        onClick={() => setExpandedId(isExpanded ? null : r.id)}
                                        className="text-[11px] text-muted-foreground hover:text-foreground"
                                      >
                                        {notes.length} note{notes.length === 1 ? "" : "s"}
                                      </button>
                                    ) : null}
                                  </div>

                                  {!isExpanded && openPreview.length > 0 ? (
                                    <ul className="mt-2 space-y-1 border-l-2 border-primary/20 pl-2.5 ml-0.5">
                                      {openPreview.map((st) => (
                                        <li key={st.id} className="flex items-center gap-2 min-w-0">
                                          <Checkbox
                                            checked={!!st.is_done}
                                            onCheckedChange={() => toggleSubtaskQuick(r.id, st)}
                                            className="shrink-0"
                                          />
                                          <span className="text-xs text-muted-foreground truncate">{st.title}</span>
                                        </li>
                                      ))}
                                      {subTotal - subDone > openPreview.length ? (
                                        <li>
                                          <button
                                            type="button"
                                            className="text-[11px] text-primary hover:underline"
                                            onClick={() => setExpandedId(r.id)}
                                          >
                                            +{subTotal - subDone - openPreview.length} more
                                          </button>
                                        </li>
                                      ) : null}
                                    </ul>
                                  ) : null}

                                  {!isExpanded && subTotal === 0 ? (
                                    <button
                                      type="button"
                                      onClick={() => setExpandedId(r.id)}
                                      className="mt-2 inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground"
                                    >
                                      <Plus className="h-3 w-3" />
                                      Break into steps
                                    </button>
                                  ) : null}
                                </div>
                              </div>
                            </div>
                          )}
                        </td>
                        <td className="px-2 py-3 align-top text-center">
                          <StatusCell
                            status={nowStatus}
                            isCurrent
                            onSelect={(status) => setStatus(r, occurrenceKey, status)}
                            title="This meeting"
                          />
                        </td>
                        {visibleColumns.map((col) => {
                          const st = statusForColumn(map, col.key, col.date);
                          return (
                            <td key={col.key} className="px-1 py-3 align-top text-center">
                              <StatusCell
                                status={st}
                                isCurrent={occurrenceInScorecardWeek(occurrenceKey, col.date)}
                                onSelect={(status) => setStatus(r, col.key, status)}
                                title={`${col.weekLabel} · ${col.date.toLocaleDateString()}`}
                              />
                            </td>
                          );
                        })}
                        <td className="px-2 py-3 align-top">
                          {isEditing ? (
                            <div className="flex flex-col gap-1">
                              <Button size="sm" className="h-7 text-xs" onClick={() => saveEdit(r)}>Save</Button>
                              <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => setEditingId(null)}>Cancel</Button>
                            </div>
                          ) : (
                            <Popover>
                              <PopoverTrigger asChild>
                                <Button size="icon" variant="ghost" className="h-8 w-8 text-muted-foreground">
                                  <MoreHorizontal className="h-4 w-4" />
                                </Button>
                              </PopoverTrigger>
                              <PopoverContent align="end" className="w-48 p-1.5">
                                <button
                                  type="button"
                                  className="w-full flex items-center gap-2 text-left rounded-md px-2.5 py-2 text-sm hover:bg-muted"
                                  onClick={() => setExpandedId(isExpanded ? null : r.id)}
                                >
                                  <ListChecks className="h-3.5 w-3.5" />
                                  {isExpanded ? "Hide steps" : "Steps & notes"}
                                </button>
                                <button
                                  type="button"
                                  className="w-full flex items-center gap-2 text-left rounded-md px-2.5 py-2 text-sm hover:bg-muted"
                                  onClick={() => promoteToHeadline(r)}
                                >
                                  <Megaphone className="h-3.5 w-3.5" />Headline
                                </button>
                                <button
                                  type="button"
                                  className="w-full flex items-center gap-2 text-left rounded-md px-2.5 py-2 text-sm hover:bg-muted"
                                  onClick={() => toggleParked(r)}
                                >
                                  <ParkingCircle className="h-3.5 w-3.5" />
                                  {r.parked ? "Unpark" : "Park"}
                                </button>
                                {isHost ? (
                                  <>
                                    <button
                                      type="button"
                                      className="w-full flex items-center gap-2 text-left rounded-md px-2.5 py-2 text-sm hover:bg-muted"
                                      onClick={() => startEdit(r)}
                                    >
                                      <Pencil className="h-3.5 w-3.5" />Edit
                                    </button>
                                    <button
                                      type="button"
                                      className="w-full flex items-center gap-2 text-left rounded-md px-2.5 py-2 text-sm text-destructive hover:bg-destructive/10"
                                      onClick={() => deleteGem(r)}
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />Delete
                                    </button>
                                  </>
                                ) : null}
                              </PopoverContent>
                            </Popover>
                          )}
                        </td>
                      </tr>
                      {isExpanded && !isEditing ? (
                        <tr className="border-b border-border/40">
                          <td colSpan={3 + visibleColumns.length + 1} className="p-0">
                            <div className="flex flex-col md:flex-row border-t border-border/30">
                              <GemNotesSection
                                rockId={r.id}
                                notes={notes}
                                eventId={eventId}
                                occurrenceKey={occurrenceKey}
                                session={session}
                                identityKey={identityKey}
                                isHost={isHost}
                              />
                              <GemSubtasksSection
                                rockId={r.id}
                                subtasks={rockSubtasks}
                                eventId={eventId}
                                occurrenceKey={occurrenceKey}
                              />
                            </div>
                          </td>
                        </tr>
                      ) : null}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-[2fr_1fr_auto_auto_auto_auto_auto] gap-2 items-end">
          <Input value={newDesc} onChange={(e) => setNewDesc(e.target.value)} placeholder="Gem description" />
          <Input value={newOwner} onChange={(e) => setNewOwner(e.target.value)} placeholder="Owner" list="gems-owners" />
          <Select value={newHorizon} onValueChange={setNewHorizon}>
            <SelectTrigger className="h-9 w-full min-w-[110px]"><SelectValue /></SelectTrigger>
            <SelectContent>
              {HORIZON_OPTIONS.map((o) => (
                <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={String(newYear)} onValueChange={(v) => setNewYear(Number(v))}>
            <SelectTrigger className="h-9 w-[100px]"><SelectValue /></SelectTrigger>
            <SelectContent>
              {yearOptions.map((y) => (
                <SelectItem key={y} value={String(y)}>{y}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          {newHorizon === "quarterly" ? (
            <Select value={String(newQuarter)} onValueChange={(v) => setNewQuarter(Number(v))}>
              <SelectTrigger className="h-9 w-[90px]"><SelectValue /></SelectTrigger>
              <SelectContent>
                {[1, 2, 3, 4].map((q) => (
                  <SelectItem key={q} value={String(q)}>Q{q}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : (
            <div className="h-9 w-[90px]" />
          )}
          <DatePicker
            value={newDueDate}
            onChange={setNewDueDate}
            placeholder="Due date"
            className="h-9"
          />
          <Button className={l10PrimaryBtn} onClick={addGem} disabled={adding}><Plus className="h-4 w-4" />Add</Button>
        </div>
        <label className="inline-flex items-center gap-2 text-sm text-muted-foreground cursor-pointer">
          <Checkbox checked={newParked} onCheckedChange={(v) => setNewParked(!!v)} />
          Add to parking lot
        </label>
        <datalist id="gems-owners">{users.map((u) => <option key={u.ghl_id} value={u.name || u.email || u.ghl_id} />)}</datalist>

        <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5"><span className="inline-block h-2.5 w-2.5 rounded-full bg-emerald-500" /> On track</span>
          <span className="inline-flex items-center gap-1.5"><span className="inline-block h-2.5 w-2.5 rounded-full bg-destructive" /> Off track</span>
          <span className="inline-flex items-center gap-1.5"><span className="inline-block h-2.5 w-2.5 rounded-full bg-primary" /> Done</span>
          <span className="inline-flex items-center gap-1.5"><span className="inline-block h-2.5 w-2.5 rounded-full bg-slate-400" /> Not done</span>
          <span className="inline-flex items-center gap-1.5"><span className="inline-block h-2.5 w-2.5 rounded-full bg-violet-500" /> Cancelled</span>
          <span className="inline-flex items-center gap-1.5"><span className="inline-block h-2.5 w-2.5 rounded-full bg-muted-foreground/25" /> Not set</span>
          <span>Click a week dot and pick a status.</span>
          {!isHost ? <span>Only hosts can edit or delete gems.</span> : null}
        </div>
      </div>
    </div>
  );
}
