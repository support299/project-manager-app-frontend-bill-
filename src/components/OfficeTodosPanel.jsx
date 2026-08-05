import { useMemo, useState } from "react";
import { Plus, Trash2, RotateCcw, Check, ChevronDown, ChevronRight, Megaphone } from "lucide-react";
import { toast } from "sonner";
import {
  useGetOfficeTodosQuery,
  useCreateOfficeTodoMutation,
  useUpdateOfficeTodoMutation,
  useDeleteOfficeTodoMutation,
  useGetOfficeTodoActivitiesQuery,
  useCreateOfficeTodoActivityMutation,
  useDeleteOfficeTodoActivityMutation,
} from "@/api/officeTodosApi.js";
import { useCreateLevel10HeadlineMutation } from "@/api/level10Api.js";
import { useSession } from "@/hooks/useSession.js";
import { getIdentity } from "@/utils/session.js";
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
import { cn } from "@/utils/cn.js";
import { OwnerAvatar, OwnerMineFilter, ownerMatchesMine } from "@/components/level10/level10Ui.jsx";

const WHO_NONE = "__none__";
const WHO_ALL = "All";

function apiError(err, fallback) {
  const data = err?.data;
  if (data?.data?.error) return String(data.data.error);
  if (data?.error) return String(data.error);
  if (data?.detail) return String(data.detail);
  if (Array.isArray(data?.errors) && data.errors[0]?.detail) return String(data.errors[0].detail);
  return err?.message || fallback;
}

function formatDue(value) {
  if (!value) return "—";
  const d = new Date(`${value}T00:00:00`);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString();
}

export function OfficeTodosPanel({
  locationId,
  eventId,
  occurrenceKey,
  users = [],
  compact = false,
  enableHeadlinePromote = false,
  /** Hide the panel's own title when parent already shows one (e.g. Level 10 meeting). */
  embedded = false,
  mineNames = [],
}) {
  const session = useSession();
  const locId = locationId || session.ghlLocationId;
  const skip = !session.loaded || !locId || !eventId;
  const queryParams = {
    ...(locId ? { location_id: locId } : {}),
    ...(eventId ? { event_id: eventId } : {}),
  };

  const resolvedMineNames = useMemo(() => {
    if (mineNames.length) return mineNames;
    return [session.name, session.email, getIdentity()?.name, getIdentity()?.email].filter(Boolean);
  }, [mineNames, session.name, session.email]);

  const { data: todos = [], isLoading } = useGetOfficeTodosQuery(queryParams, { skip });
  const [createTodo] = useCreateOfficeTodoMutation();
  const [updateTodo] = useUpdateOfficeTodoMutation();
  const [deleteTodo] = useDeleteOfficeTodoMutation();
  const [createHeadline] = useCreateLevel10HeadlineMutation();

  const [draftTitle, setDraftTitle] = useState("");
  const [draftWho, setDraftWho] = useState(WHO_NONE);
  const [draftDue, setDraftDue] = useState("");
  const [busyId, setBusyId] = useState(null);
  const [expandedId, setExpandedId] = useState(null);
  const [ownerFilter, setOwnerFilter] = useState("all");

  const whoOptions = useMemo(() => {
    const names = users
      .map((u) => u.name || u.email || u.ghl_id)
      .filter(Boolean);
    return [...new Set(names)].sort((a, b) => a.localeCompare(b));
  }, [users]);

  const { openItems, doneItems, subtasksByParent, ownerFilterCounts } = useMemo(() => {
    const open = [];
    const done = [];
    const subtasks = new Map();
    for (const t of todos) {
      if (t.parent_id) {
        const list = subtasks.get(t.parent_id) ?? [];
        list.push(t);
        subtasks.set(t.parent_id, list);
        continue;
      }
      if (t.is_done) done.push(t);
      else open.push(t);
    }
    const matchOwner = (t) => {
      if (ownerFilter === "mine") return ownerMatchesMine(t.who, resolvedMineNames);
      if (ownerFilter === "unassigned") {
        const w = String(t.who || "").trim();
        return !w || w === WHO_ALL;
      }
      return true;
    };
    const filteredOpen = open.filter(matchOwner);
    const filteredDone = done.filter(matchOwner);
    const allParents = [...open, ...done];
    return {
      openItems: filteredOpen,
      doneItems: filteredDone,
      subtasksByParent: subtasks,
      ownerFilterCounts: {
        all: allParents.length,
        mine: allParents.filter((t) => ownerMatchesMine(t.who, resolvedMineNames)).length,
        unassigned: allParents.filter((t) => {
          const w = String(t.who || "").trim();
          return !w || w === WHO_ALL;
        }).length,
      },
    };
  }, [todos, ownerFilter, resolvedMineNames]);

  async function handleAdd(e) {
    e?.preventDefault?.();
    const title = draftTitle.trim();
    if (!title || !locId || !eventId) return;
    if (draftWho === WHO_NONE) {
      toast.error("Who is required");
      return;
    }
    if (!draftDue) {
      toast.error("Date is required");
      return;
    }
    try {
      await createTodo({
        title,
        who: draftWho,
        due_date: draftDue,
        location_id: locId,
        event_id: eventId,
        created_by: session.name || undefined,
        parent_id: null,
      }).unwrap();
      setDraftTitle("");
      setDraftWho(WHO_NONE);
      setDraftDue("");
      toast.success("Added to To Do");
    } catch (err) {
      toast.error(apiError(err, "Could not add item"));
    }
  }

  async function setDone(todo, isDone) {
    setBusyId(todo.id);
    try {
      await updateTodo({ id: todo.id, is_done: isDone, event_id: eventId }).unwrap();
      toast.success(isDone ? "Moved to To Done" : "Moved back to To Do");
    } catch (err) {
      toast.error(apiError(err, "Could not update item"));
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(todo) {
    setBusyId(todo.id);
    try {
      await deleteTodo(todo.id).unwrap();
      toast.success("Deleted");
    } catch (err) {
      toast.error(apiError(err, "Could not delete item"));
    } finally {
      setBusyId(null);
    }
  }

  async function promoteToHeadline(todo) {
    if (!eventId || !occurrenceKey) return;
    try {
      await createHeadline({
        eventId,
        occurrence_key: occurrenceKey,
        kind: "business",
        text: todo.title,
      }).unwrap();
      toast.success("Promoted to headline");
    } catch (err) {
      toast.error(apiError(err, "Could not promote to headline"));
    }
  }

  const loading = !session.loaded || isLoading;
  const canPromote = enableHeadlinePromote && eventId && occurrenceKey;
  const hideTitle = compact || embedded;

  return (
    <div className={hideTitle ? "w-full" : "max-w-4xl"}>
      {!hideTitle && (
        <div className="mb-5">
          <h2 className="text-2xl font-bold tracking-tight">To-Do Review</h2>
          <p className="text-sm text-muted-foreground mt-1">
            Meeting to-dos for this event (shared across all occurrences if recurring) · 5 minutes
          </p>
        </div>
      )}

      <form
        onSubmit={handleAdd}
        className="mb-8 grid grid-cols-1 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_170px_auto] gap-2.5 items-stretch"
      >
        <Input
          value={draftTitle}
          onChange={(e) => setDraftTitle(e.target.value)}
          placeholder="What do we need to do?"
          disabled={loading || !locId || !eventId}
          className="h-11 rounded-xl"
        />
        <Select value={draftWho} onValueChange={setDraftWho} disabled={loading || !locId || !eventId}>
          <SelectTrigger className="h-11 rounded-xl">
            <SelectValue placeholder="Who" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={WHO_NONE}>Who</SelectItem>
            <SelectItem value={WHO_ALL}>All</SelectItem>
            {whoOptions.map((name) => (
              <SelectItem key={name} value={name}>
                {name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <DatePicker
          value={draftDue}
          onChange={setDraftDue}
          disabled={loading || !locId || !eventId}
          placeholder="Due date"
          className="h-11 rounded-xl"
        />
        <Button
          type="submit"
          className="h-11 rounded-xl px-5 font-semibold"
          disabled={
            !draftTitle.trim() ||
            draftWho === WHO_NONE ||
            !draftDue ||
            loading ||
            !locId ||
            !eventId
          }
        >
          <Plus className="h-4 w-4" />
          Add
        </Button>
      </form>

      <div className="mb-4">
        <OwnerMineFilter
          value={ownerFilter}
          onChange={setOwnerFilter}
          counts={ownerFilterCounts}
        />
      </div>

      {loading ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : (
        <div className="space-y-8">
          <TodoSection
            heading="Open"
            count={openItems.length}
            emptyTitle="No open to-dos"
            empty="Add a commitment above — assign an owner and due date so nothing slips."
            items={openItems}
            subtasksByParent={subtasksByParent}
            busyId={busyId}
            expandedId={expandedId}
            onToggleExpand={setExpandedId}
            onToggleTodo={(todo) => setDone(todo, !todo.is_done)}
            onDeleteTodo={handleDelete}
            locId={locId}
            eventId={eventId}
            session={session}
            canPromote={canPromote}
            onPromote={promoteToHeadline}
          />
          <TodoSection
            heading="Completed"
            count={doneItems.length}
            emptyTitle="Nothing completed yet"
            empty="Checked-off items show up here so the team can see progress."
            items={doneItems}
            subtasksByParent={subtasksByParent}
            busyId={busyId}
            expandedId={expandedId}
            onToggleExpand={setExpandedId}
            onToggleTodo={(todo) => setDone(todo, !todo.is_done)}
            onDeleteTodo={handleDelete}
            locId={locId}
            eventId={eventId}
            session={session}
            canPromote={canPromote}
            onPromote={promoteToHeadline}
            restore
          />
        </div>
      )}
    </div>
  );
}

function TodoSection({
  heading,
  count,
  empty,
  emptyTitle,
  items,
  subtasksByParent,
  busyId,
  expandedId,
  onToggleExpand,
  onToggleTodo,
  onDeleteTodo,
  locId,
  eventId,
  session,
  canPromote,
  onPromote,
  restore = false,
}) {
  return (
    <section>
      <div className="flex items-baseline justify-between gap-3 mb-3">
        <h3 className="text-sm font-semibold text-foreground tracking-tight">
          {heading}
        </h3>
        <span className="text-xs text-muted-foreground tabular-nums">{count}</span>
      </div>
      {items.length === 0 ? (
        <div className="rounded-xl bg-muted/30 px-4 py-6 text-center">
          {emptyTitle ? (
            <div className="text-sm font-medium text-foreground/80 mb-1">{emptyTitle}</div>
          ) : null}
          <p className="text-sm text-muted-foreground max-w-md mx-auto leading-relaxed">{empty}</p>
        </div>
      ) : (
        <div className="rounded-xl overflow-hidden bg-card ring-1 ring-black/[0.04] dark:ring-white/[0.08]">
          <div className="hidden sm:grid grid-cols-[4.5rem_minmax(0,1fr)_9rem_6.5rem_4.5rem] gap-3 px-4 py-2.5 border-b border-border/40 bg-muted/20 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            <span aria-hidden />
            <span>Task</span>
            <span>Owner</span>
            <span>Due</span>
            <span className="text-right">Actions</span>
          </div>
          <ul className="divide-y divide-border/40">
            {items.map((todo) => (
              <TodoRowGroup
                key={todo.id}
                todo={todo}
                subtasks={subtasksByParent.get(todo.id) ?? []}
                busy={busyId === todo.id}
                expanded={expandedId === todo.id}
                onToggleExpand={() => onToggleExpand(expandedId === todo.id ? null : todo.id)}
                onToggleTodo={onToggleTodo}
                onDeleteTodo={onDeleteTodo}
                locId={locId}
                eventId={eventId}
                session={session}
                canPromote={canPromote}
                onPromote={() => onPromote(todo)}
                restore={restore}
              />
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

function TodoRowGroup({
  todo,
  subtasks,
  busyId,
  onToggleTodo,
  onDeleteTodo,
  expanded,
  onToggleExpand,
  locId,
  eventId,
  session,
  canPromote,
  onPromote,
  restore = false,
}) {
  const [createTodo] = useCreateOfficeTodoMutation();
  const [subTitle, setSubTitle] = useState("");
  const [addingSub, setAddingSub] = useState(false);

  async function addSubtask() {
    const title = subTitle.trim();
    if (!title || !locId || !eventId) return;
    setAddingSub(true);
    try {
      await createTodo({
        title,
        who: todo.who || WHO_ALL,
        due_date: todo.due_date,
        location_id: locId,
        event_id: eventId,
        parent_id: todo.id,
        created_by: session.name || undefined,
      }).unwrap();
      setSubTitle("");
      toast.success("Subtask added");
    } catch (err) {
      toast.error(apiError(err, "Could not add subtask"));
    } finally {
      setAddingSub(false);
    }
  }

  return (
    <li>
      <TodoRow
        todo={todo}
        busy={busyId === todo.id}
        onToggle={() => onToggleTodo(todo)}
        onDelete={() => onDeleteTodo(todo)}
        restore={restore}
        expanded={expanded}
        onToggleExpand={onToggleExpand}
        hasSubtasks={subtasks.length > 0}
        canPromote={canPromote}
        onPromote={onPromote}
      />
      {subtasks.map((st) => (
        <TodoRow
          key={st.id}
          todo={st}
          busy={busyId === st.id}
          onToggle={() => onToggleTodo(st)}
          onDelete={() => onDeleteTodo(st)}
          restore={restore}
          nested
        />
      ))}
      {expanded ? (
        <div className="border-t bg-muted/15 px-3 py-3 space-y-3">
          <div className="flex gap-2">
            <Input
              value={subTitle}
              onChange={(e) => setSubTitle(e.target.value)}
              placeholder="Add subtask…"
              className="h-8"
              onKeyDown={(e) => { if (e.key === "Enter") addSubtask(); }}
            />
            <Button size="sm" className="h-8" onClick={addSubtask} disabled={addingSub}>
              <Plus className="h-3.5 w-3.5" />
            </Button>
          </div>
          <TodoActivities todoId={todo.id} eventId={eventId} session={session} />
        </div>
      ) : null}
    </li>
  );
}

function TodoActivities({ todoId, eventId, session }) {
  const { data: activities = [], isLoading } = useGetOfficeTodoActivitiesQuery(todoId);
  const [createActivity] = useCreateOfficeTodoActivityMutation();
  const [deleteActivity] = useDeleteOfficeTodoActivityMutation();
  const [body, setBody] = useState("");
  const [saving, setSaving] = useState(false);

  const authorName = session.name || getIdentity()?.name || "";
  const authorIdentity = getIdentity()?.email || getIdentity()?.name || authorName;

  async function submit() {
    const text = body.trim();
    if (!text) return toast.error("Activity note is required");
    if (!authorName.trim()) return toast.error("Please sign in to add activity");
    setSaving(true);
    try {
      await createActivity({
        todoId,
        event_id: eventId,
        author_name: authorName.trim(),
        author_identity: authorIdentity,
        body: text,
      }).unwrap();
      setBody("");
    } catch (err) {
      toast.error(apiError(err, "Could not add activity"));
    } finally {
      setSaving(false);
    }
  }

  async function remove(activity) {
    try {
      await deleteActivity({ todoId, activityId: activity.id }).unwrap();
    } catch (err) {
      toast.error(apiError(err, "Could not delete activity"));
    }
  }

  if (isLoading) return <p className="text-xs text-muted-foreground">Loading activity…</p>;

  return (
    <div>
      <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">Activity</div>
      {activities.length === 0 ? (
        <p className="text-xs text-muted-foreground mb-2">No activity yet.</p>
      ) : (
        <ul className="space-y-2 mb-2">
          {activities.map((a) => (
            <li key={a.id} className="text-sm group flex gap-2">
              <div className="flex-1 min-w-0">
                <span className="font-medium text-xs">{a.author_name}</span>
                <span className="text-[10px] text-muted-foreground ml-2">
                  {new Date(a.created_at).toLocaleDateString()}
                </span>
                <p className="text-foreground/90 whitespace-pre-wrap">{a.body}</p>
              </div>
              <button
                type="button"
                onClick={() => remove(a)}
                className="opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-destructive shrink-0"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="space-y-2">
        <Textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="Log progress or notes…"
          rows={2}
          className="text-sm"
        />
        <Button size="sm" onClick={submit} disabled={saving}>Add activity</Button>
      </div>
    </div>
  );
}

function TodoRow({
  todo,
  busy,
  onToggle,
  onDelete,
  restore = false,
  nested = false,
  expanded,
  onToggleExpand,
  hasSubtasks,
  canPromote,
  onPromote,
}) {
  return (
    <div
      className={cn(
        "group grid grid-cols-1 sm:grid-cols-[4.5rem_minmax(0,1fr)_9rem_6.5rem_4.5rem] gap-2 sm:gap-3 items-center px-4 py-3 transition-colors hover:bg-muted/25",
        nested && "bg-muted/10 border-t border-dashed",
      )}
    >
      <div className="flex items-center gap-2 min-w-0">
        {!nested && onToggleExpand ? (
          <button
            type="button"
            onClick={onToggleExpand}
            className="shrink-0 h-5 w-5 flex items-center justify-center text-muted-foreground hover:text-foreground"
            aria-label={expanded ? "Collapse" : "Expand"}
          >
            {expanded || hasSubtasks ? (
              expanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />
            ) : (
              <ChevronRight className="h-4 w-4 opacity-30" />
            )}
          </button>
        ) : nested ? (
          <span className="w-5 shrink-0" />
        ) : (
          <span className="w-5 shrink-0" />
        )}
        {restore ? (
          <button
            type="button"
            onClick={onToggle}
            disabled={busy}
            title="Move back to To Do"
            className="shrink-0 h-5 w-5 rounded-md bg-emerald-500 text-white flex items-center justify-center shadow-sm"
          >
            <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
          </button>
        ) : (
          <Checkbox
            checked={false}
            disabled={busy}
            onCheckedChange={() => onToggle()}
            aria-label={`Mark "${todo.title}" done`}
            className="h-5 w-5 rounded-md border-muted-foreground/35 shadow-none data-[state=checked]:border-primary"
          />
        )}
      </div>

      <div
        className={cn(
          "text-sm min-w-0 break-words leading-snug",
          nested && "pl-2 border-l-2 border-muted",
          todo.is_done ? "text-muted-foreground line-through" : "text-foreground font-medium",
        )}
      >
        {todo.title}
      </div>

      <div className="text-sm text-muted-foreground truncate pl-7 sm:pl-0">
        <span className="inline-flex items-center gap-1.5 min-w-0">
          <OwnerAvatar name={todo.who && todo.who !== WHO_ALL ? todo.who : null} />
          <span className="truncate">{todo.who || "—"}</span>
        </span>
      </div>
      <div className="text-sm text-muted-foreground whitespace-nowrap pl-7 sm:pl-0">{formatDue(todo.due_date)}</div>

      <div className="flex items-center justify-end gap-0.5 pl-7 sm:pl-0">
        {canPromote && !nested ? (
          <button
            type="button"
            onClick={onPromote}
            disabled={busy}
            title="Promote to headline"
            className="p-1.5 text-muted-foreground hover:text-foreground rounded-md hover:bg-muted"
          >
            <Megaphone className="h-4 w-4" />
          </button>
        ) : null}
        {restore ? (
          <button
            type="button"
            onClick={onToggle}
            disabled={busy}
            title="Move to To Do"
            className="p-1.5 text-muted-foreground hover:text-foreground rounded-md hover:bg-muted"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
        ) : null}
        <button
          type="button"
          onClick={onDelete}
          disabled={busy}
          title="Delete"
          className="p-1.5 text-muted-foreground hover:text-destructive rounded-md hover:bg-destructive/10"
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
