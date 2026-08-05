import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { Plus, Pencil, Trash2, Maximize2, Minimize2, BarChart3, ChevronDown, ChevronRight, CalendarDays, History, List } from "lucide-react";
import { toast } from "sonner";
import {
  useCreateLevel10MeasurableMutation,
  useUpdateLevel10MeasurableMutation,
  useDeleteLevel10MeasurableMutation,
  useUpsertLevel10MeasurableValueMutation,
  useCreateLevel10MeasurableValueEntryMutation,
  useDeleteLevel10MeasurableValueEntryMutation,
} from "@/api/level10Api.js";
import {
  buildScorecardMonthColumns,
  buildScorecardWeekColumns,
  buildScorecardYearArchive,
  filterColumnsForCadence,
  filterScorecardColumnsByRange,
  findMonthlyValue,
  indexMeasurableValues,
  parseOccurrenceDate,
  sameScorecardDay,
  occurrenceInScorecardWeek,
  scorecardArchiveYears,
  scorecardCellStatus,
  scorecardQuarterFromDate,
  scorecardSumAvg,
  scorecardWinRate,
  scorecardYearOptions,
  scorecardRangeLabel,
  goalOperatorLabel,
  formatScorecardWeekRangeLabel,
} from "@/utils/level10.js";
import { Button } from "@/components/ui/Button.jsx";
import { Input } from "@/components/ui/Input.jsx";
import { Textarea } from "@/components/ui/Textarea.jsx";
import { DatePicker } from "@/components/ui/DatePicker.jsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/Select.jsx";
import { PanelHeader, EmptyState, l10Surface, l10Inset } from "@/components/level10/level10Ui.jsx";
import { cn } from "@/utils/cn.js";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/Dialog.jsx";
import { Label } from "@/components/ui/Label.jsx";

const SCORECARD_CADENCE_OPTIONS = [
  { value: "weekly", label: "Weekly" },
  { value: "biweekly", label: "Biweekly" },
  { value: "monthly", label: "Monthly" },
];

const GOAL_OPERATOR_OPTIONS = [
  { value: "gte", label: "≥" },
  { value: "lte", label: "≤" },
  { value: "gt", label: ">" },
  { value: "lt", label: "<" },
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

function formatGoalDisplay(goal, op = "gte") {
  if (goal == null) return "—";
  return `${goalOperatorLabel(op)}${formatScorecardNum(goal)}`;
}

function filterEntriesForPeriod(valueEntries, measurableId, periodKey) {
  return valueEntries.filter(
    (e) => e.measurable_id === measurableId
      && (e.occurrence_key === periodKey || sameScorecardDay(e.occurrence_key, periodKey)),
  );
}

function countEntriesForPeriod(valueEntries, measurableId, periodKey) {
  if (!valueEntries?.length || !measurableId || !periodKey) return 0;
  return filterEntriesForPeriod(valueEntries, measurableId, periodKey).length;
}

/** Line chart locked to 12 month columns — sits in the History table so dots match JAN–DEC. */
function HistoryYearChart({
  months,
  labels = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
  height = 72,
}) {
  const n = months.length || 12;
  const parsed = months.map((v) => {
    if (v == null || v === "") return null;
    const num = Number(v);
    return Number.isFinite(num) ? num : null;
  });
  const plotted = parsed
    .map((v, i) => (v == null ? null : { v, i }))
    .filter(Boolean);

  if (plotted.length === 0) {
    return (
      <div className="flex items-center justify-center text-xs text-muted-foreground" style={{ height }}>
        No values to chart
      </div>
    );
  }

  const nums = plotted.map((p) => p.v);
  const min = Math.min(...nums);
  const max = Math.max(...nums);
  const span = max - min || 1;
  const padY = 10;

  function yPct(v) {
    const y = padY + (1 - (v - min) / span) * (height - padY * 2);
    return (y / height) * 100;
  }

  function xy(i, v) {
    return { x: i + 0.5, y: padY + (1 - (v - min) / span) * (height - padY * 2), v, i };
  }

  const segments = [];
  let run = [];
  parsed.forEach((v, i) => {
    if (v == null) {
      if (run.length) {
        segments.push(run);
        run = [];
      }
      return;
    }
    run.push(xy(i, v));
  });
  if (run.length) segments.push(run);

  return (
    <div className="relative w-full text-primary" style={{ height }} role="img" aria-label="Monthly trend">
      <svg
        viewBox={`0 0 ${n} ${height}`}
        width="100%"
        height={height}
        preserveAspectRatio="none"
        className="absolute inset-0 block"
      >
        {Array.from({ length: n }, (_, i) => (
          <line
            key={`g-${i}`}
            x1={i + 0.5}
            x2={i + 0.5}
            y1={0}
            y2={height}
            stroke="currentColor"
            strokeOpacity="0.07"
            strokeWidth="1"
            vectorEffect="non-scaling-stroke"
          />
        ))}
        {segments.map((seg, si) => (
          seg.length >= 2 ? (
            <polyline
              key={`s-${si}`}
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinejoin="round"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
              points={seg.map((p) => `${p.x},${p.y}`).join(" ")}
            />
          ) : null
        ))}
      </svg>
      <div className="absolute inset-0 grid" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>
        {parsed.map((v, i) => (
          <div key={labels[i] || i} className="relative flex justify-center">
            {v != null ? (
              <span
                className="absolute h-2.5 w-2.5 -translate-y-1/2 rounded-full bg-primary shadow-sm ring-2 ring-background"
                style={{ top: `${yPct(v)}%` }}
                title={`${labels[i]}: ${v}`}
              />
            ) : null}
          </div>
        ))}
      </div>
    </div>
  );
}


function MetricEntriesSection({
  eventId,
  measurableId,
  periodKey,
  valueEntries,
  occurrenceKey,
}) {
  const entries = useMemo(
    () => filterEntriesForPeriod(valueEntries, measurableId, periodKey),
    [valueEntries, measurableId, periodKey],
  );
  const [label, setLabel] = useState("");
  const [amount, setAmount] = useState("");
  const [adding, setAdding] = useState(false);
  const [createEntry] = useCreateLevel10MeasurableValueEntryMutation();
  const [deleteEntry] = useDeleteLevel10MeasurableValueEntryMutation();

  async function addEntry() {
    const trimmed = label.trim();
    if (!trimmed) return toast.error("Label is required");
    const amountNum = amount.trim() === "" ? null : Number(amount);
    if (amountNum !== null && Number.isNaN(amountNum)) return toast.error("Amount must be a number");
    setAdding(true);
    try {
      await createEntry({
        eventId,
        measurableId,
        occurrence_key: periodKey || occurrenceKey,
        label: trimmed,
        amount: amountNum,
      }).unwrap();
      setLabel("");
      setAmount("");
      toast.success("Entry added");
    } catch (err) {
      toast.error(apiError(err, "Failed to add entry"));
    } finally {
      setAdding(false);
    }
  }

  async function removeEntry(entry) {
    if (!confirm(`Remove "${entry.label}"?`)) return;
    try {
      await deleteEntry({ eventId, measurableId, entryId: entry.id }).unwrap();
      toast.success("Entry removed");
    } catch (err) {
      toast.error(apiError(err, "Failed to remove entry"));
    }
  }

  return (
    <div className="space-y-3">
      {entries.length === 0 ? (
        <p className="text-sm text-muted-foreground">No entries for this period yet.</p>
      ) : (
        <ul className="space-y-1.5">
          {entries.map((e) => (
            <li key={e.id} className="flex items-center gap-2 rounded-lg bg-muted/40 px-3 py-2">
              <span className="text-sm flex-1 min-w-0 truncate">{e.label}</span>
              {e.amount != null ? (
                <span className="text-sm tabular-nums font-medium shrink-0">{formatScorecardNum(e.amount)}</span>
              ) : null}
              <Button
                size="icon"
                variant="ghost"
                className="h-7 w-7 shrink-0 text-muted-foreground hover:text-destructive"
                onClick={() => removeEntry(e)}
                title="Delete entry"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </li>
          ))}
        </ul>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-[1fr_0.75fr_auto] gap-2">
        <Input
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder="Person or company"
          className="h-9"
          onKeyDown={(e) => { if (e.key === "Enter") addEntry(); }}
        />
        <Input
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          placeholder="Amount (optional)"
          inputMode="decimal"
          className="h-9"
        />
        <Button className="h-9" onClick={addEntry} disabled={adding}>
          <Plus className="h-4 w-4" />Add
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        Add people/companies — count updates the scorecard number (or sum of amounts if set)
      </p>
    </div>
  );
}

const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function isCurrentScorecardWeekCol(col, occurrenceKey) {
  if (!col || !occurrenceKey) return false;
  const weekStart = col.date || col.key;
  return (
    sameScorecardDay(col.key, occurrenceKey)
    || occurrenceInScorecardWeek(occurrenceKey, weekStart)
  );
}

/** Scroll scorecard grid so the current period column is in view (not stuck on first week/month). */
function scrollToCurrentScorecardPeriod(container, { stickyLeftPx = 336, stickyRightPx = 100 } = {}) {
  if (!container) return;
  const current = container.querySelector("[data-scorecard-current='true']");
  if (!current) return;
  const cRect = container.getBoundingClientRect();
  const tRect = current.getBoundingClientRect();
  const visibleLeft = cRect.left + stickyLeftPx;
  const visibleRight = cRect.right - stickyRightPx;
  const alreadyVisible = tRect.left >= visibleLeft - 8 && tRect.right <= visibleRight + 8;
  if (alreadyVisible) return;
  const targetCenter = tRect.left + tRect.width / 2;
  const viewCenter = (visibleLeft + visibleRight) / 2;
  container.scrollLeft += targetCenter - viewCenter;
}

function useScrollScorecardToCurrent(deps, opts) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    let cancelled = false;
    const run = () => {
      if (!cancelled) scrollToCurrentScorecardPeriod(el, opts);
    };
    const raf = requestAnimationFrame(() => {
      requestAnimationFrame(run);
    });
    const t = window.setTimeout(run, 80);
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      window.clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- callers pass explicit deps
  }, deps);
  return ref;
}

function stickyColClasses(wide) {
  if (wide) {
    return {
      ownerH: "sticky left-0 z-30 w-[120px] min-w-[120px] max-w-[120px] bg-muted px-2 py-2 text-left font-semibold",
      metricH: "sticky left-[120px] z-30 w-[280px] min-w-[280px] max-w-[280px] bg-muted px-2 py-2 text-left font-semibold",
      goalH: "sticky left-[400px] z-30 w-[88px] min-w-[88px] max-w-[88px] bg-emerald-100 dark:bg-emerald-950 px-1.5 py-2 text-center font-semibold text-emerald-800 dark:text-emerald-200 shadow-[2px_0_4px_-2px_rgba(0,0,0,0.15)]",
      ownerC: "sticky left-0 z-20 w-[120px] min-w-[120px] max-w-[120px] bg-card px-2 py-1.5 align-middle",
      metricC: "sticky left-[120px] z-20 w-[280px] min-w-[280px] max-w-[280px] bg-card px-2 py-1.5 align-middle overflow-hidden",
      goalC: "sticky left-[400px] z-20 w-[88px] min-w-[88px] max-w-[88px] bg-card px-1.5 py-1.5 align-middle text-center shadow-[2px_0_4px_-2px_rgba(0,0,0,0.12)]",
      actionsH: "sticky right-0 z-30 w-[148px] min-w-[148px] max-w-[148px] bg-muted px-1.5 py-2 text-right font-semibold shadow-[-2px_0_4px_-2px_rgba(0,0,0,0.15)]",
      actionsC: "sticky right-0 z-20 w-[148px] min-w-[148px] max-w-[148px] bg-card px-1.5 py-1.5 align-middle shadow-[-2px_0_4px_-2px_rgba(0,0,0,0.12)]",
    };
  }
  return {
    ownerH: "sticky left-0 z-30 w-[100px] min-w-[100px] max-w-[100px] bg-muted px-2 py-2 text-left font-semibold",
    metricH: "sticky left-[100px] z-30 w-[160px] min-w-[160px] max-w-[160px] bg-muted px-2 py-2 text-left font-semibold",
    goalH: "sticky left-[260px] z-30 w-[76px] min-w-[76px] max-w-[76px] bg-emerald-100 dark:bg-emerald-950 px-1.5 py-2 text-center font-semibold text-emerald-800 dark:text-emerald-200 shadow-[2px_0_4px_-2px_rgba(0,0,0,0.15)]",
    ownerC: "sticky left-0 z-20 w-[100px] min-w-[100px] max-w-[100px] bg-card px-2 py-1.5 align-middle",
    metricC: "sticky left-[100px] z-20 w-[160px] min-w-[160px] max-w-[160px] bg-card px-2 py-1.5 align-middle overflow-hidden",
    goalC: "sticky left-[260px] z-20 w-[76px] min-w-[76px] max-w-[76px] bg-card px-1.5 py-1.5 align-middle text-center shadow-[2px_0_4px_-2px_rgba(0,0,0,0.12)]",
    actionsH: "sticky right-0 z-30 w-[140px] min-w-[140px] max-w-[140px] bg-muted px-1.5 py-2 text-right font-semibold shadow-[-2px_0_4px_-2px_rgba(0,0,0,0.15)]",
    actionsC: "sticky right-0 z-20 w-[140px] min-w-[140px] max-w-[140px] bg-card px-1.5 py-1.5 align-middle shadow-[-2px_0_4px_-2px_rgba(0,0,0,0.12)]",
  };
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

function formatScorecardNum(n) {
  if (n == null || Number.isNaN(Number(n))) return "—";
  const num = Number(n);
  if (Number.isInteger(num)) return String(num);
  return num.toLocaleString(undefined, { maximumFractionDigits: 2 });
}

function cellTone(status) {
  if (status === "on") return "bg-emerald-500/25 border-emerald-500/40 text-emerald-900 dark:text-emerald-100";
  if (status === "off") return "bg-destructive/20 border-destructive/40 text-destructive";
  return "bg-background border-border";
}

function resolveWeekActual(valueMap, colKey) {
  if (!valueMap) return { actual: null, key: colKey };
  const row = valueMap.get(colKey);
  if (row) return { actual: row.actual ?? null, key: colKey };
  for (const [k, v] of valueMap) {
    if (sameScorecardDay(k, colKey)) return { actual: v.actual ?? null, key: k };
  }
  return { actual: null, key: colKey };
}

function ScorecardCellInput({ valueKey, actual, status, disabled, onCommit, onOpenDetail, entryCount = 0 }) {
  return (
    <div className="inline-flex flex-col items-center gap-0.5 min-w-[5.25rem]">
      <Input
        defaultValue={actual == null ? "" : String(actual)}
        key={valueKey}
        disabled={disabled}
        onBlur={(e) => {
          const cur = actual == null ? "" : String(actual);
          if (e.target.value !== cur) onCommit(e.target.value);
        }}
        onDoubleClick={() => onOpenDetail?.()}
        placeholder="—"
        inputMode="decimal"
        className={`h-8 w-full text-center text-xs tabular-nums px-1 border ${cellTone(status)} ${disabled ? "opacity-40" : ""}`}
      />
      {onOpenDetail ? (
        <button
          type="button"
          onClick={onOpenDetail}
          className={cn(
            "inline-flex items-center justify-center gap-0.5 max-w-full rounded px-1 py-0.5",
            "text-[10px] font-medium leading-none",
            entryCount > 0
              ? "text-primary hover:bg-primary/10"
              : "text-muted-foreground hover:text-foreground hover:bg-muted",
          )}
          title="View and add period entries"
          aria-label={entryCount > 0 ? `View entries (${entryCount})` : "View entries"}
        >
          <List className="h-3 w-3 shrink-0" />
          <span className="truncate">
            {entryCount > 0 ? `Entries · ${entryCount}` : "Entries"}
          </span>
        </button>
      ) : null}
    </div>
  );
}

function WeeklyMetricsTable({
  wide,
  weeklyMeasurables,
  visibleWeekColumns,
  occurrenceKey,
  rowWeekPoints,
  rowStats,
  setActual,
  onOpenMetricDetail,
  onOpenCellDetail,
  renderMetricActions,
  valueEntries = [],
}) {
  const sticky = stickyColClasses(wide);
  const scrollRef = useScrollScorecardToCurrent(
    [visibleWeekColumns, occurrenceKey, weeklyMeasurables.length, wide],
    {
      stickyLeftPx: wide ? 488 : 336,
      stickyRightPx: wide ? 148 : 140,
    },
  );

  if (weeklyMeasurables.length === 0) {
    return (
      <EmptyState
        icon={BarChart3}
        title="No weekly metrics yet"
        description="Add a measurable below with Weekly or Biweekly cadence to start tracking."
      />
    );
  }

  return (
    <div
      ref={scrollRef}
      className={cn(l10Inset, "max-w-full h-full overflow-auto overscroll-contain bg-card [-webkit-overflow-scrolling:touch]")}
    >
      <table className="w-max text-sm border-separate border-spacing-0">
        <thead>
          <tr className="border-b text-xs uppercase tracking-wide text-muted-foreground">
            <th className={sticky.ownerH}>Owner</th>
            <th className={sticky.metricH}>Success Metrics</th>
            <th className={sticky.goalH}>Goal/Week</th>
            {visibleWeekColumns.map((col) => {
              const isCurrent = isCurrentScorecardWeekCol(col, occurrenceKey);
              return (
              <th
                key={col.key}
                data-scorecard-current={isCurrent ? "true" : undefined}
                className={`relative z-0 px-1 py-2 text-center font-semibold min-w-[5.5rem] bg-muted ${
                  isCurrent ? "text-primary" : ""
                }`}
                title={col.date.toLocaleDateString()}
              >
                <button
                  type="button"
                  className="w-full normal-case tracking-normal font-semibold text-[11px] leading-tight hover:text-primary"
                  onClick={() => onOpenCellDetail?.(null, col.key)}
                  title="View period entries"
                >
                  {col.rangeLabel}
                </button>
                <div className="font-normal normal-case tracking-normal opacity-60 text-[10px]">
                  W{col.weekNum}
                </div>
              </th>
              );
            })}
            <th className="relative z-0 px-2 py-2 text-center font-semibold min-w-[4.25rem] bg-muted">Average</th>
            <th className="relative z-0 px-2 py-2 text-center font-semibold min-w-[4.25rem] bg-muted">Total</th>
            <th className="relative z-0 px-2 py-2 text-center font-semibold min-w-[4.25rem] bg-muted">Win %</th>
            <th className={sticky.actionsH}>
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {weeklyMeasurables.map((m) => {
            const points = rowWeekPoints(m);
            const stats = rowStats(points, m.goal, m.goal_operator || "gte");

            return (
              <tr key={m.id} className="border-b last:border-0 group/row">
                <td className={sticky.ownerC}>
                  <span className="block truncate text-sm font-medium" title={m.owner || undefined}>
                    {m.owner || "—"}
                  </span>
                </td>
                <td className={sticky.metricC}>
                  <button
                    type="button"
                    className={`block w-full max-w-full text-left font-medium hover:text-primary ${wide ? "whitespace-normal break-words" : "truncate"}`}
                    title={m.name}
                    onClick={() => onOpenMetricDetail?.(m)}
                  >
                    {m.name}
                    {(m.cadence || "weekly") === "biweekly" && (
                      <span className="ml-1 text-[10px] uppercase text-muted-foreground">Bi</span>
                    )}
                  </button>
                </td>
                <td className={sticky.goalC}>
                  <span
                    className="inline-block max-w-full truncate text-sm font-semibold tabular-nums bg-emerald-500/15 text-emerald-800 dark:text-emerald-200 px-1.5 py-1 rounded"
                    title={m.goal == null ? undefined : formatGoalDisplay(m.goal, m.goal_operator || "gte")}
                  >
                    {formatGoalDisplay(m.goal, m.goal_operator || "gte")}
                  </span>
                </td>
                {points.map((p) => (
                  <td
                    key={`${m.id}-${p.key}`}
                    className={`relative z-0 px-1 py-1.5 text-center align-middle bg-card ${p.isCurrent ? "bg-primary/5" : ""}`}
                  >
                    <ScorecardCellInput
                      valueKey={`${m.id}-w-${p.key}-${p.actual ?? ""}`}
                      actual={p.actual}
                      status={p.status}
                      disabled={!p.active}
                      onCommit={(raw) => setActual(m, p.key, raw)}
                      onOpenDetail={() => onOpenCellDetail?.(m, p.key)}
                      entryCount={countEntriesForPeriod(valueEntries, m.id, p.key)}
                    />
                  </td>
                ))}
                <td className="relative z-0 px-2 py-1.5 text-center tabular-nums text-sm font-medium text-muted-foreground bg-card">
                  {formatScorecardNum(stats.avg)}
                </td>
                <td className="relative z-0 px-2 py-1.5 text-center tabular-nums text-sm font-semibold bg-card">
                  {formatScorecardNum(stats.sum)}
                </td>
                <td className="relative z-0 px-2 py-1.5 text-center tabular-nums text-sm font-medium bg-card">
                  {stats.win == null ? "—" : `${formatScorecardNum(stats.win)}%`}
                </td>
                <td className={sticky.actionsC}>
                  {renderMetricActions(m)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function ScorecardPanel({
  eventId,
  event,
  occurrenceKey,
  measurables,
  values,
  valueEntries = [],
  isHost,
  users,
}) {
  const meetingDate = useMemo(
    () => parseOccurrenceDate(occurrenceKey) || new Date(),
    [occurrenceKey],
  );
  const meetingYear = meetingDate.getFullYear();
  const meetingQuarter = scorecardQuarterFromDate(meetingDate);

  const [viewYear, setViewYear] = useState(meetingYear);
  const [weekRange, setWeekRange] = useState(String(meetingQuarter));
  const [historyMetricId, setHistoryMetricId] = useState(null);

  const [newName, setNewName] = useState("");
  const [newOwner, setNewOwner] = useState("");
  const [newGoal, setNewGoal] = useState("");
  const [newGoalOp, setNewGoalOp] = useState("gte");
  const [newCadence, setNewCadence] = useState("weekly");
  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [editGoal, setEditGoal] = useState("");
  const [editGoalOp, setEditGoalOp] = useState("gte");
  const [editName, setEditName] = useState("");
  const [editOwner, setEditOwner] = useState("");
  const [editCadence, setEditCadence] = useState("weekly");
  const [savingEdit, setSavingEdit] = useState(false);
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");
  const [detailMetric, setDetailMetric] = useState(null);
  const [detailNotes, setDetailNotes] = useState("");
  const [savingNotes, setSavingNotes] = useState(false);
  const [expandedOpen, setExpandedOpen] = useState(false);
  const [monthlyOpen, setMonthlyOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [cellDetail, setCellDetail] = useState(null);

  const [createMeasurable] = useCreateLevel10MeasurableMutation();
  const [updateMeasurable] = useUpdateLevel10MeasurableMutation();
  const [deleteMeasurableMut] = useDeleteLevel10MeasurableMutation();
  const [upsertValue] = useUpsertLevel10MeasurableValueMutation();

  const valuesByMeasurable = useMemo(() => indexMeasurableValues(values), [values]);

  const yearOptions = useMemo(
    () => scorecardYearOptions(event, values),
    [event, values],
  );

  const yearWeekColumns = useMemo(
    () => buildScorecardWeekColumns(event, viewYear, values),
    [event, viewYear, values],
  );

  const visibleWeekColumns = useMemo(() => {
    if (weekRange === "year") {
      return yearWeekColumns.map((col, i) => ({
        ...col,
        weekNum: i + 1,
        rangeLabel: formatScorecardWeekRangeLabel(col.date),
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
          .flatMap((y) => buildScorecardWeekColumns(event, y, values));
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
        rangeLabel: formatScorecardWeekRangeLabel(col.date),
      };
    });
  }, [yearWeekColumns, weekRange, customFrom, customTo, viewYear, event, values, occurrenceKey]);

  const monthColumns = useMemo(() => buildScorecardMonthColumns(viewYear), [viewYear]);

  const weeklyMeasurables = useMemo(
    () => measurables.filter((m) => (m.cadence || "weekly") !== "monthly"),
    [measurables],
  );
  const monthlyMeasurables = useMemo(
    () => measurables.filter((m) => m.cadence === "monthly"),
    [measurables],
  );

  const archiveYears = useMemo(
    () => scorecardArchiveYears(event, values, 5),
    [event, values],
  );

  const liveDetail = useMemo(
    () => (detailMetric ? measurables.find((m) => m.id === detailMetric.id) || detailMetric : null),
    [detailMetric, measurables],
  );

  const historyMetric = useMemo(() => {
    if (!measurables.length) return null;
    if (historyMetricId) {
      return measurables.find((m) => m.id === historyMetricId) || measurables[0];
    }
    return monthlyMeasurables[0] || weeklyMeasurables[0] || measurables[0];
  }, [measurables, historyMetricId, monthlyMeasurables, weeklyMeasurables]);

  const historyArchiveRows = useMemo(() => {
    if (!historyMetric) return [];
    const rows = buildScorecardYearArchive({
      measurable: historyMetric,
      valuesByMeasurable,
      years: archiveYears,
    });
    // Only show years with data — plus current meeting year for context
    return rows.filter((row) => {
      if (!row) return false;
      if (row.year === meetingYear) return true;
      const hasData = row.months?.some((m) => m != null) || row.sum != null;
      return hasData;
    });
  }, [historyMetric, valuesByMeasurable, archiveYears, meetingYear]);

  function openCellDetail(measurable, periodKey) {
    if (measurable) {
      setCellDetail({ measurable, periodKey });
      return;
    }
    const m = weeklyMeasurables[0] || monthlyMeasurables[0] || measurables[0];
    if (m) setCellDetail({ measurable: m, periodKey });
  }

  function openMetricDetail(m) {
    openCellDetail(m, occurrenceKey);
  }

  useEffect(() => {
    if (monthlyMeasurables.length > 0) setMonthlyOpen(true);
  }, [monthlyMeasurables.length]);

  useEffect(() => {
    if (!detailMetric) return;
    if (!measurables.some((m) => m.id === detailMetric.id)) setDetailMetric(null);
  }, [measurables, detailMetric]);

  useEffect(() => {
    if (!editingId) return;
    if (!measurables.some((m) => m.id === editingId)) setEditingId(null);
  }, [measurables, editingId]);

  const editingMeasurable = useMemo(
    () => (editingId ? measurables.find((m) => m.id === editingId) : null),
    [editingId, measurables],
  );

  useEffect(() => {
    if (liveDetail) setDetailNotes(liveDetail.notes || "");
  }, [liveDetail?.id, liveDetail?.notes]);

  useEffect(() => {
    setViewYear(meetingYear);
    setWeekRange(String(meetingQuarter));
  }, [meetingYear, meetingQuarter, occurrenceKey]);

  async function addMeasurable() {
    const name = newName.trim();
    if (!name) return toast.error("Measurable name is required");
    const goalNum = newGoal.trim() === "" ? null : Number(newGoal);
    if (goalNum !== null && Number.isNaN(goalNum)) return toast.error("Goal must be a number");
    setAdding(true);
    try {
      await createMeasurable({
        eventId,
        occurrence_key: occurrenceKey,
        name,
        owner: newOwner.trim() || null,
        goal: goalNum,
        goal_operator: newGoalOp,
        cadence: newCadence,
        sort_order: measurables.length,
      }).unwrap();
      setNewName("");
      setNewOwner("");
      setNewGoal("");
      setNewGoalOp("gte");
      setNewCadence("weekly");
      toast.success("Measurable added");
    } catch (err) {
      toast.error(apiError(err, "Failed to add measurable"));
    } finally {
      setAdding(false);
    }
  }

  async function setActual(m, periodKey, raw) {
    const num = raw.trim() === "" ? null : Number(raw);
    if (num !== null && Number.isNaN(num)) return toast.error("Actual must be a number");
    try {
      await upsertValue({
        eventId,
        measurableId: m.id,
        occurrence_key: periodKey,
        actual: num,
      }).unwrap();
    } catch (err) {
      toast.error(apiError(err, "Failed to update actual"));
    }
  }

  function startEdit(m) {
    setEditingId(m.id);
    setEditName(m.name);
    setEditOwner(m.owner || "");
    setEditGoal(m.goal == null ? "" : String(m.goal));
    setEditGoalOp(m.goal_operator || "gte");
    setEditCadence(m.cadence || "weekly");
  }

  async function saveEdit() {
    const m = measurables.find((x) => x.id === editingId);
    if (!m) return;
    if (!isHost) return toast.error("Only meeting hosts can edit measurables");
    const goalNum = editGoal.trim() === "" ? null : Number(editGoal);
    if (goalNum !== null && Number.isNaN(goalNum)) return toast.error("Goal must be a number");
    if (!editName.trim()) return toast.error("Success metric name is required");
    setSavingEdit(true);
    try {
      await updateMeasurable({
        eventId,
        measurableId: m.id,
        occurrence_key: occurrenceKey,
        name: editName.trim(),
        owner: editOwner.trim() || null,
        goal: goalNum,
        goal_operator: editGoalOp,
        cadence: editCadence,
      }).unwrap();
      setEditingId(null);
      toast.success("Measurable updated");
    } catch (err) {
      toast.error(apiError(err, "Failed to update measurable"));
    } finally {
      setSavingEdit(false);
    }
  }

  function cancelEdit() {
    setEditingId(null);
    setSavingEdit(false);
  }

  async function deleteMeasurable(m) {
    if (!isHost) return toast.error("Only meeting hosts can delete measurables");
    if (!confirm(`Delete measurable "${m.name}"? This removes it from all occurrences.`)) return;
    try {
      await deleteMeasurableMut({ eventId, measurableId: m.id, occurrence_key: occurrenceKey }).unwrap();
      if (detailMetric?.id === m.id) setDetailMetric(null);
      if (historyMetricId === m.id) setHistoryMetricId(null);
      toast.success("Measurable deleted");
    } catch (err) {
      toast.error(apiError(err, "Failed to delete measurable"));
    }
  }

  async function saveNotes() {
    if (!liveDetail) return;
    if (!isHost) return toast.error("Only meeting hosts can edit notes");
    setSavingNotes(true);
    try {
      await updateMeasurable({
        eventId,
        measurableId: liveDetail.id,
        occurrence_key: occurrenceKey,
        notes: detailNotes.trim() || null,
      }).unwrap();
      toast.success("Notes saved");
    } catch (err) {
      toast.error(apiError(err, "Failed to save notes"));
    } finally {
      setSavingNotes(false);
    }
  }

  function rowWeekPoints(m) {
    const cadence = m.cadence || "weekly";
    const valueMap = valuesByMeasurable.get(m.id);
    const activeCols = filterColumnsForCadence(yearWeekColumns, visibleWeekColumns, cadence, event);
    const activeKeys = new Set(activeCols.map((c) => c.key));

    return visibleWeekColumns.map((col) => {
      const active = cadence === "weekly" || activeKeys.has(col.key);
      if (!active) {
        return {
          key: col.key,
          actual: null,
          status: "none",
          active: false,
          isCurrent: isCurrentScorecardWeekCol(col, occurrenceKey),
        };
      }
      const { actual, key } = resolveWeekActual(valueMap, col.key);
      return {
        key,
        actual,
        status: scorecardCellStatus(actual, m.goal, m.goal_operator || "gte"),
        active: true,
        isCurrent: isCurrentScorecardWeekCol(col, occurrenceKey),
      };
    });
  }

  function rowStats(points, goal, op = "gte") {
    const nums = points.filter((p) => p.active).map((p) => p.actual);
    const { sum, avg } = scorecardSumAvg(nums);
    const win = scorecardWinRate(
      points.filter((p) => p.active).map((p) => ({ actual: p.actual })),
      goal,
      op,
    );
    return { sum, avg, win };
  }

  function renderMetricActions(m) {
    return (
      <div className="flex items-center justify-end gap-0.5">
        <Button
          size="sm"
          variant="ghost"
          className="h-7 text-xs px-1.5 text-muted-foreground hover:text-foreground"
          onClick={() => setDetailMetric(m)}
          title="Notes"
        >
          Notes
        </Button>
        {isHost ? (
          <>
            <Button
              size="sm"
              variant="ghost"
              className="h-7 text-xs px-1.5 text-muted-foreground hover:text-foreground"
              onClick={() => startEdit(m)}
              title="Edit measurable"
            >
              <Pencil className="h-3.5 w-3.5 mr-1" />
              Edit
            </Button>
            <Button
              size="icon"
              variant="ghost"
              className="h-7 w-7 text-muted-foreground hover:text-destructive"
              onClick={() => deleteMeasurable(m)}
              title="Delete"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          </>
        ) : null}
      </div>
    );
  }

  const rangeTitle = weekRange === "year"
    ? `Weeks 1–${yearWeekColumns.length || 52} · ${viewYear}`
    : scorecardRangeLabel(weekRange, viewYear);
  const stickyCompact = stickyColClasses(false);
  const monthlyScrollRef = useScrollScorecardToCurrent(
    [monthColumns, meetingDate.getMonth(), meetingYear, viewYear, monthlyOpen, monthlyMeasurables.length],
    { stickyLeftPx: 336, stickyRightPx: 140 },
  );

  const weeklyTableProps = {
    weeklyMeasurables,
    visibleWeekColumns,
    occurrenceKey,
    rowWeekPoints,
    rowStats,
    setActual,
    onOpenMetricDetail: openMetricDetail,
    onOpenCellDetail: openCellDetail,
    renderMetricActions,
    valueEntries,
  };

  return (
    <div className="p-5 sm:p-6 space-y-4 min-w-0 max-w-full overflow-x-hidden">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <PanelHeader
          icon={BarChart3}
          title="Scorecard"
          description="Track weekly goals · averages · totals · history"
          className="mb-0"
        />
        <div className="flex flex-wrap items-center gap-2">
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
          <Button
            type="button"
            size="icon"
            variant="outline"
            className="h-9 w-9 shrink-0 rounded-lg"
            title="Expand scorecard"
            onClick={() => setExpandedOpen(true)}
            disabled={weeklyMeasurables.length === 0}
          >
            <Maximize2 className="h-4 w-4" />
            <span className="sr-only">Expand scorecard</span>
          </Button>
        </div>
      </div>

      {/* —— Weekly Success Metrics —— */}
      <section className="space-y-2 min-w-0">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold tracking-tight text-foreground">
            Weekly metrics
            <span className="ml-2 text-xs font-normal text-muted-foreground">{rangeTitle}</span>
          </h3>
          {weeklyMeasurables.length > 0 && visibleWeekColumns.length > 4 ? (
            <div className="text-[11px] text-muted-foreground hidden sm:block">Scroll for more weeks →</div>
          ) : null}
        </div>

        <WeeklyMetricsTable wide={false} {...weeklyTableProps} />
      </section>

      {/* Full-screen weekly metrics */}
      <Dialog open={expandedOpen} onOpenChange={setExpandedOpen}>
        <DialogContent className="fixed inset-3 left-3 top-3 right-3 bottom-3 z-50 flex h-auto max-h-none w-auto max-w-none translate-x-0 translate-y-0 flex-col gap-3 overflow-hidden p-4 sm:rounded-xl">
          <DialogHeader className="shrink-0 pr-8">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <DialogTitle>Weekly Success Metrics</DialogTitle>
                <DialogDescription>{rangeTitle} · edit cells here · Esc or close to exit</DialogDescription>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Select value={String(viewYear)} onValueChange={(v) => setViewYear(Number(v))}>
                  <SelectTrigger className="h-9 w-[100px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {yearOptions.map((y) => (
                      <SelectItem key={y} value={String(y)}>{y}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select value={weekRange} onValueChange={setWeekRange}>
                  <SelectTrigger className="h-9 w-[150px]">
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
                <Button type="button" size="sm" variant="outline" onClick={() => setExpandedOpen(false)}>
                  <Minimize2 className="h-4 w-4 mr-1.5" />
                  Exit
                </Button>
              </div>
            </div>
          </DialogHeader>
          <div className="min-h-0 flex-1">
            <WeeklyMetricsTable wide {...weeklyTableProps} />
          </div>
        </DialogContent>
      </Dialog>

      {/* —— Monthly Success Metrics —— */}
      <section className="min-w-0 rounded-xl ring-1 ring-black/[0.04] dark:ring-white/[0.08] overflow-hidden bg-background">
        <button
          type="button"
          onClick={() => setMonthlyOpen((o) => !o)}
          className="w-full flex items-center gap-2 px-3 py-2.5 text-left hover:bg-muted/30 transition-colors"
        >
          {monthlyOpen ? <ChevronDown className="h-4 w-4 text-muted-foreground shrink-0" /> : <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />}
          <CalendarDays className="h-4 w-4 text-muted-foreground shrink-0" />
          <span className="text-sm font-semibold text-foreground">Monthly metrics</span>
          <span className="text-xs text-muted-foreground">{viewYear}</span>
          <span className="ml-auto text-xs text-muted-foreground tabular-nums">
            {monthlyMeasurables.length}
          </span>
        </button>

        {monthlyOpen ? (
          <div className="px-3 pb-3 space-y-2 border-t border-border/40">
            {monthlyMeasurables.length === 0 ? (
              <EmptyState
                icon={CalendarDays}
                title="No monthly metrics"
                description="Add a measurable below and set cadence to Monthly."
              />
            ) : (
          <div
            ref={monthlyScrollRef}
            className={cn(l10Inset, "max-w-full overflow-x-auto overscroll-x-contain bg-card [-webkit-overflow-scrolling:touch]")}
          >
            <table className="w-max text-sm border-separate border-spacing-0">
              <thead>
                <tr className="border-b border-border/50 text-[11px] uppercase tracking-wider text-muted-foreground">
                  <th className={stickyCompact.ownerH}>Owner</th>
                  <th className={stickyCompact.metricH}>Success Metrics</th>
                  <th className={stickyCompact.goalH}>Goal</th>
                  {monthColumns.map((col) => {
                    const isCurrent = viewYear === meetingYear && col.month === meetingDate.getMonth();
                    return (
                      <th
                        key={col.key}
                        data-scorecard-current={isCurrent ? "true" : undefined}
                        className={`relative z-0 px-1 py-2 text-center font-semibold min-w-[5.5rem] bg-muted/50 ${isCurrent ? "text-primary" : ""}`}
                      >
                        <button
                          type="button"
                          className="hover:text-primary"
                          onClick={() => openCellDetail(null, col.key)}
                          title="View period entries"
                        >
                          {col.label}
                        </button>
                      </th>
                    );
                  })}
                  <th className="relative z-0 px-2 py-2 text-center font-semibold min-w-[4.5rem] bg-muted/50">Average</th>
                  <th className="relative z-0 px-2 py-2 text-center font-semibold min-w-[4.5rem] bg-muted/50">Total</th>
                  <th className="relative z-0 px-2 py-2 text-center font-semibold min-w-[4.5rem] bg-muted/50">Win %</th>
                  <th className={stickyCompact.actionsH}>
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {monthlyMeasurables.map((m) => {
                  const valueMap = valuesByMeasurable.get(m.id);
                  const points = monthColumns.map((col) => {
                    const row = findMonthlyValue(valueMap, viewYear, col.month);
                    const actual = row?.actual ?? null;
                    const isCurrent = viewYear === meetingYear && col.month === meetingDate.getMonth();
                    return {
                      key: row?.occurrence_key || col.key,
                      actual,
                      status: scorecardCellStatus(actual, m.goal, m.goal_operator || "gte"),
                      isCurrent,
                    };
                  });
                  const stats = rowStats(
                    points.map((p) => ({ ...p, active: true })),
                    m.goal,
                    m.goal_operator || "gte",
                  );

                  return (
                    <tr key={m.id} className="border-b border-border/40 last:border-0 hover:bg-muted/20">
                      <td className={stickyCompact.ownerC}>
                        <span className="block truncate text-sm font-medium" title={m.owner || undefined}>
                          {m.owner || "—"}
                        </span>
                      </td>
                      <td className={stickyCompact.metricC}>
                        <button
                          type="button"
                          className="block w-full max-w-full truncate text-left font-medium hover:text-foreground"
                          title={m.name}
                          onClick={() => openMetricDetail(m)}
                        >
                          {m.name}
                        </button>
                      </td>
                      <td className={stickyCompact.goalC}>
                        <span
                          className="inline-block max-w-full truncate text-sm font-semibold tabular-nums bg-emerald-500/15 text-emerald-800 dark:text-emerald-200 px-1.5 py-1 rounded"
                          title={m.goal == null ? undefined : formatGoalDisplay(m.goal, m.goal_operator || "gte")}
                        >
                          {formatGoalDisplay(m.goal, m.goal_operator || "gte")}
                        </span>
                      </td>
                      {points.map((p) => (
                        <td
                          key={`${m.id}-${p.key}`}
                          className={`relative z-0 px-1 py-1.5 text-center align-middle bg-card ${p.isCurrent ? "bg-muted/40" : ""}`}
                        >
                          <ScorecardCellInput
                            valueKey={`${m.id}-m-${p.key}-${p.actual ?? ""}`}
                            actual={p.actual}
                            status={p.status}
                            onCommit={(raw) => setActual(m, p.key, raw)}
                            onOpenDetail={() => openCellDetail(m, p.key)}
                            entryCount={countEntriesForPeriod(valueEntries, m.id, p.key)}
                          />
                        </td>
                      ))}
                      <td className="relative z-0 px-2 py-1.5 text-center tabular-nums text-sm font-medium text-muted-foreground bg-card">
                        {formatScorecardNum(stats.avg)}
                      </td>
                      <td className="relative z-0 px-2 py-1.5 text-center tabular-nums text-sm font-semibold bg-card">
                        {formatScorecardNum(stats.sum)}
                      </td>
                      <td className="relative z-0 px-2 py-1.5 text-center tabular-nums text-sm font-medium bg-card">
                        {stats.win == null ? "—" : `${formatScorecardNum(stats.win)}%`}
                      </td>
                      <td className={stickyCompact.actionsC}>
                        {renderMetricActions(m)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
            )}
          </div>
        ) : null}
      </section>

      {/* —— Multi-year history —— */}
      {measurables.length > 0 && (
        <section className="min-w-0 rounded-xl ring-1 ring-black/[0.04] dark:ring-white/[0.08] overflow-hidden bg-background">
          <button
            type="button"
            onClick={() => setHistoryOpen((o) => !o)}
            className="w-full flex items-center gap-2 px-3 py-2.5 text-left hover:bg-muted/30 transition-colors"
          >
            {historyOpen ? <ChevronDown className="h-4 w-4 text-muted-foreground shrink-0" /> : <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />}
            <History className="h-4 w-4 text-muted-foreground shrink-0" />
            <span className="text-sm font-semibold text-foreground">History</span>
            <span className="text-xs text-muted-foreground">Year archive</span>
            <span className="ml-auto text-xs text-muted-foreground tabular-nums">
              {historyArchiveRows.length} yr
            </span>
          </button>

          {historyOpen ? (
            <div className="px-3 pb-3 space-y-2 border-t border-border/40">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between pt-2">
                <p className="text-xs text-muted-foreground">
                  Chart sits in the same month columns as the numbers — one view.
                </p>
                <Select
                  value={historyMetric?.id || ""}
                  onValueChange={setHistoryMetricId}
                >
                  <SelectTrigger className="h-9 w-full sm:w-[260px] rounded-lg">
                    <SelectValue placeholder="Select metric" />
                  </SelectTrigger>
                  <SelectContent>
                    {measurables.map((m) => (
                      <SelectItem key={m.id} value={m.id}>
                        {m.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {historyArchiveRows.length === 0 ? (
                <EmptyState
                  icon={History}
                  title="No history yet"
                  description="Enter weekly or monthly values and they’ll roll up here by year."
                />
              ) : (
              <div className={cn(l10Inset, "max-w-full overflow-x-auto overscroll-x-contain bg-card [-webkit-overflow-scrolling:touch]")}>
                <table className="w-max min-w-full text-xs border-collapse table-fixed">
                  <colgroup>
                    <col className="w-[3.5rem]" />
                    {MONTH_SHORT.map((label) => (
                      <col key={label} className="w-[3.25rem]" />
                    ))}
                    <col className="w-[4.5rem]" />
                    <col className="w-[4.5rem]" />
                    <col className="w-[4.5rem]" />
                  </colgroup>
                  <thead>
                    <tr className="uppercase tracking-wider text-muted-foreground border-b border-border/50 bg-muted/30">
                      <th className="px-2 py-2 text-left font-medium sticky left-0 bg-muted/30 z-10">Year</th>
                      {MONTH_SHORT.map((label) => (
                        <th key={label} className="px-1.5 py-2 text-center font-medium">{label}</th>
                      ))}
                      <th className="px-2 py-2 text-right font-medium">Avg</th>
                      <th className="px-2 py-2 text-right font-medium">Total</th>
                      <th className="px-2 py-2 text-right font-medium">Growth %</th>
                    </tr>
                  </thead>
                  <tbody>
                    {historyArchiveRows.map((row) => (
                      <Fragment key={row.year}>
                        <tr className="border-t border-border/40 bg-muted/10">
                          <td className="px-2 py-2 align-middle text-[10px] font-semibold uppercase tracking-wide text-muted-foreground sticky left-0 bg-muted/10 z-10">
                            Trend
                          </td>
                          <td colSpan={12} className="p-0 align-bottom">
                            <HistoryYearChart months={row.months} labels={MONTH_SHORT} height={72} />
                          </td>
                          <td colSpan={3} className="bg-muted/5" aria-hidden />
                        </tr>
                        <tr className="border-t border-border/30 hover:bg-muted/20">
                          <td className="px-2 py-1.5 font-semibold sticky left-0 bg-card z-10">{row.year}</td>
                          {row.months.map((val, mi) => {
                            const cellStatus = historyMetric?.goal != null
                              ? scorecardCellStatus(val, historyMetric.goal, historyMetric.goal_operator || "gte")
                              : "none";
                            return (
                            <td
                              key={`${row.year}-${mi}`}
                              className={`px-1.5 py-1.5 text-center tabular-nums ${
                                val == null
                                  ? "text-muted-foreground/50"
                                  : cellStatus === "on"
                                    ? "bg-emerald-500/15 text-emerald-800 dark:text-emerald-200"
                                    : cellStatus === "off"
                                      ? "bg-destructive/10 text-destructive"
                                      : ""
                              }`}
                            >
                              {formatScorecardNum(val)}
                            </td>
                            );
                          })}
                          <td className="px-2 py-1.5 text-right tabular-nums text-muted-foreground">
                            {formatScorecardNum(row.avg)}
                          </td>
                          <td className="px-2 py-1.5 text-right tabular-nums font-medium">
                            {formatScorecardNum(row.sum)}
                          </td>
                          <td
                            className={`px-2 py-1.5 text-right tabular-nums ${
                              row.growthPct == null
                                ? "text-muted-foreground"
                                : row.growthPct >= 0
                                  ? "text-emerald-600"
                                  : "text-destructive"
                            }`}
                          >
                            {row.growthPct == null
                              ? "—"
                              : `${row.growthPct >= 0 ? "+" : ""}${formatScorecardNum(row.growthPct)}%`}
                          </td>
                        </tr>
                      </Fragment>
                    ))}
                  </tbody>
                </table>
              </div>
              )}
            </div>
          ) : null}
        </section>
      )}

      {/* —— Add measurable —— */}
      <div className={cn(l10Surface, "p-3 sm:p-4")}>
        <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-2.5">
          Add measurable
        </div>
        <div className="grid grid-cols-1 md:grid-cols-[2fr_1fr_0.55fr_0.7fr_0.9fr_auto] gap-2">
          <Input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Success metric name" className="h-10 rounded-xl" />
          <Input value={newOwner} onChange={(e) => setNewOwner(e.target.value)} placeholder="Owner" list="scorecard-owners" className="h-10 rounded-xl" />
          <datalist id="scorecard-owners">
            {users.map((u) => <option key={u.ghl_id} value={u.name || u.email || u.ghl_id} />)}
          </datalist>
          <Select value={newGoalOp} onValueChange={setNewGoalOp}>
            <SelectTrigger className="h-10 rounded-xl"><SelectValue /></SelectTrigger>
            <SelectContent>
              {GOAL_OPERATOR_OPTIONS.map((o) => (
                <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Input value={newGoal} onChange={(e) => setNewGoal(e.target.value)} placeholder="Goal" inputMode="decimal" className="h-10 rounded-xl" />
          <Select value={newCadence} onValueChange={setNewCadence}>
            <SelectTrigger className="h-10 rounded-xl"><SelectValue placeholder="Cadence" /></SelectTrigger>
            <SelectContent>
              {SCORECARD_CADENCE_OPTIONS.map((c) => (
                <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button className="h-10 rounded-xl font-semibold" onClick={addMeasurable} disabled={adding}>
            <Plus className="h-4 w-4" />Add
          </Button>
        </div>
        {!isHost && (
          <p className="mt-2.5 text-xs text-muted-foreground">
            Anyone can add measurables and set actuals. Only hosts can edit goals or delete.
          </p>
        )}
      </div>

      <Dialog open={!!editingMeasurable} onOpenChange={(o) => { if (!o) cancelEdit(); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Edit measurable</DialogTitle>
            <DialogDescription>
              Update name, owner, goal, or cadence. Week and month values stay as entered.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-1">
            <div className="space-y-1.5">
              <Label htmlFor="edit-metric-name">Success metric</Label>
              <Input
                id="edit-metric-name"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                placeholder="Success metric name"
                className="h-10"
                autoFocus
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="edit-metric-owner">Owner</Label>
              <Input
                id="edit-metric-owner"
                value={editOwner}
                onChange={(e) => setEditOwner(e.target.value)}
                placeholder="Owner"
                list="scorecard-owners-edit"
                className="h-10"
              />
              <datalist id="scorecard-owners-edit">
                {users.map((u) => (
                  <option key={u.ghl_id} value={u.name || u.email || u.ghl_id} />
                ))}
              </datalist>
            </div>
            <div className="grid grid-cols-[0.7fr_1fr] gap-2">
              <div className="space-y-1.5">
                <Label>Goal operator</Label>
                <Select value={editGoalOp} onValueChange={setEditGoalOp}>
                  <SelectTrigger className="h-10"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {GOAL_OPERATOR_OPTIONS.map((o) => (
                      <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-metric-goal">Goal</Label>
                <Input
                  id="edit-metric-goal"
                  value={editGoal}
                  onChange={(e) => setEditGoal(e.target.value)}
                  placeholder="Goal"
                  inputMode="decimal"
                  className="h-10"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Cadence</Label>
              <Select value={editCadence} onValueChange={setEditCadence}>
                <SelectTrigger className="h-10"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {SCORECARD_CADENCE_OPTIONS.map((c) => (
                    <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter className="gap-2 sm:gap-2">
            <Button type="button" variant="ghost" onClick={cancelEdit} disabled={savingEdit}>
              Cancel
            </Button>
            <Button type="button" onClick={saveEdit} disabled={savingEdit}>
              {savingEdit ? "Saving…" : "Save changes"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!liveDetail} onOpenChange={(o) => { if (!o) setDetailMetric(null); }}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Notes</DialogTitle>
            <DialogDescription>
              {liveDetail?.name || "Metric"}
              {liveDetail?.owner ? ` · ${liveDetail.owner}` : ""}
            </DialogDescription>
          </DialogHeader>
          {liveDetail && (
            <div className="space-y-3 mt-1">
              <Textarea
                value={detailNotes}
                onChange={(e) => setDetailNotes(e.target.value)}
                placeholder="Comments, context, follow-ups…"
                rows={6}
                disabled={!isHost}
                autoFocus
              />
              {isHost ? (
                <DialogFooter className="gap-2 sm:gap-2">
                  <Button type="button" variant="ghost" onClick={() => setDetailMetric(null)}>
                    Cancel
                  </Button>
                  <Button
                    type="button"
                    onClick={saveNotes}
                    disabled={savingNotes || detailNotes === (liveDetail.notes || "")}
                  >
                    {savingNotes ? "Saving…" : "Save notes"}
                  </Button>
                </DialogFooter>
              ) : (
                <p className="text-xs text-muted-foreground">Only hosts can edit notes.</p>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={!!cellDetail} onOpenChange={(o) => { if (!o) setCellDetail(null); }}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{cellDetail?.measurable?.name || "Period entries"}</DialogTitle>
            <DialogDescription>
              {cellDetail?.periodKey
                ? (parseOccurrenceDate(cellDetail.periodKey)?.toLocaleDateString(undefined, { dateStyle: "medium" })
                  || cellDetail.periodKey)
                : "Selected period"}
              {" · "}
              You can also edit the total directly in the scorecard cell.
            </DialogDescription>
          </DialogHeader>
          {cellDetail ? (
            <>
              {measurables.length > 1 ? (
                <Select
                  value={cellDetail.measurable.id}
                  onValueChange={(id) => {
                    const m = measurables.find((x) => x.id === id);
                    if (m) setCellDetail((prev) => ({ ...prev, measurable: m }));
                  }}
                >
                  <SelectTrigger className="h-9 mb-3">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {measurables.map((m) => (
                      <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : null}
              <MetricEntriesSection
                eventId={eventId}
                measurableId={cellDetail.measurable.id}
                periodKey={cellDetail.periodKey}
                valueEntries={valueEntries}
                occurrenceKey={occurrenceKey}
              />
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
