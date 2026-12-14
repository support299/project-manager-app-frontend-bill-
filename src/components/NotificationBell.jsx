import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bell, CheckCheck } from "lucide-react";
import { formatDistanceToNowStrict } from "date-fns";
import { toast } from "sonner";
import {
  NOTIFICATION_POLL_MS,
  useGetNotificationUnreadCountQuery,
  useGetNotificationsQuery,
  useMarkAllNotificationsReadMutation,
  useMarkNotificationReadMutation,
} from "@/api/notificationsApi.js";
import { useSession } from "@/hooks/useSession.js";
import { Button } from "@/components/ui/Button.jsx";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/Popover.jsx";
import { cn } from "@/utils/cn.js";

function timeAgo(iso) {
  try {
    return formatDistanceToNowStrict(new Date(iso), { addSuffix: true });
  } catch {
    return "";
  }
}

/**
 * Notification bell for one app module.
 * Polls the unread count every 10s (paused while the tab is hidden) and loads
 * the list only when opened. Each GHL custom menu link passes its own module,
 * so Projects and Perfect 10 never show each other's notifications.
 *
 * @param {{ module: "projects" | "perfect10", className?: string }} props
 */
export function NotificationBell({ module, className }) {
  const session = useSession();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  // Super admins log in without a GHL user, so they have no notifications.
  const skip = !session.ghlUserId;

  const { data: countData, refetch: refetchCount } = useGetNotificationUnreadCountQuery(module, {
    skip,
    pollingInterval: NOTIFICATION_POLL_MS,
    skipPollingIfUnfocused: true,
    refetchOnFocus: true,
  });
  const { data: items = [], isFetching, refetch: refetchList } = useGetNotificationsQuery(
    { module },
    // Refetch every time the popover opens so it matches the latest count.
    { skip: skip || !open, refetchOnMountOrArgChange: true },
  );
  const [markRead] = useMarkNotificationReadMutation();
  const [markAllRead, { isLoading: markingAll }] = useMarkAllNotificationsReadMutation();

  const count = countData?.count ?? 0;
  const latestId = countData?.latest_id ?? null;

  // Toast when a new unread notification arrives (not on the first load).
  const seenLatest = useRef(undefined);
  useEffect(() => {
    if (countData === undefined) return;
    const previous = seenLatest.current;
    seenLatest.current = latestId;
    if (previous === undefined || !latestId || latestId === previous) return;
    toast(count > 1 ? `You have ${count} unread notifications` : "You have a new notification", {
      action: { label: "View", onClick: () => setOpen(true) },
    });
    if (open) refetchList();
  }, [latestId, countData, count, open, refetchList]);

  const handleOpenChange = (next) => {
    setOpen(next);
    if (next) refetchCount();
  };

  const handleClick = (n) => {
    if (!n.is_read) markRead({ id: n.id, module });
    setOpen(false);
    if (n.link) navigate(n.link);
  };

  if (skip) return null;

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          size="icon"
          className={cn("relative h-9 w-9", className)}
          aria-label={count ? `Notifications (${count} unread)` : "Notifications"}
          title="Notifications"
        >
          <Bell className="h-4 w-4" />
          {count > 0 ? (
            <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold leading-none text-primary-foreground">
              {count > 99 ? "99+" : count}
            </span>
          ) : null}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[22rem] p-0">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <p className="text-sm font-semibold">Notifications</p>
          <Button
            variant="ghost"
            size="sm"
            className="h-7 px-2 text-xs"
            disabled={count === 0 || markingAll}
            onClick={() => markAllRead(module)}
          >
            <CheckCheck className="mr-1 h-3.5 w-3.5" />
            Mark all read
          </Button>
        </div>
        <div className="max-h-[26rem] overflow-y-auto">
          {items.length === 0 ? (
            <p className="px-4 py-10 text-center text-sm text-muted-foreground">
              {isFetching ? "Loading…" : "You're all caught up."}
            </p>
          ) : (
            <ul className="divide-y">
              {items.map((n) => (
                <li key={n.id}>
                  <button
                    type="button"
                    onClick={() => handleClick(n)}
                    className={cn(
                      "flex w-full gap-3 px-4 py-3 text-left transition-colors hover:bg-accent/50",
                      !n.is_read && "bg-primary/5",
                    )}
                  >
                    <span
                      className={cn(
                        "mt-1.5 h-2 w-2 shrink-0 rounded-full",
                        n.is_read ? "bg-transparent" : "bg-primary",
                      )}
                    />
                    <span className="min-w-0 flex-1">
                      <span className={cn("block text-sm leading-snug", !n.is_read && "font-medium")}>
                        {n.title}
                      </span>
                      {n.body ? (
                        <span className="mt-0.5 line-clamp-2 block text-xs text-muted-foreground">{n.body}</span>
                      ) : null}
                      <span className="mt-1 block text-[11px] text-muted-foreground">{timeAgo(n.created_at)}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
