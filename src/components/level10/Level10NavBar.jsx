import { Link } from "react-router-dom";
import { Video, LayoutDashboard, Calendar } from "lucide-react";
import { useSession } from "@/hooks/useSession.js";
import { useLocations } from "@/hooks/useLocations.js";
import { Button } from "@/components/ui/Button.jsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/Select.jsx";
import { cn } from "@/utils/cn.js";
import { NotificationBell } from "@/components/NotificationBell.jsx";

/**
 * Shared Perfect 10 top bar — Overview + Calendar tabs, location, page actions.
 * @param {"overview"|"calendar"|"meeting"} active
 */
export function Level10NavBar({
  active = "calendar",
  selectedLocationRowId,
  onLocationChange,
  actions,
  className,
}) {
  const session = useSession();
  const { locations } = useLocations();
  const showLocation =
    session.isSuperAdmin && !session.locationLocked && locations.length > 0 && onLocationChange;

  const tabs = [
    { id: "overview", to: "/level10/overview", label: "Overview", icon: LayoutDashboard },
    { id: "calendar", to: "/level10", label: "Calendar", icon: Calendar },
  ];

  return (
    <div
      className={cn(
        "sticky top-0 z-20 border-b border-border/60 bg-card/95 backdrop-blur-sm",
        className,
      )}
    >
      <div className="mx-auto flex max-w-[1600px] flex-wrap items-center gap-3 px-4 py-3">
        <div className="flex min-w-0 flex-wrap items-center gap-3 sm:gap-4">
          <Link
            to="/level10/overview"
            className="flex shrink-0 items-center gap-2 text-lg font-semibold tracking-tight text-foreground hover:opacity-90"
          >
            <Video className="h-5 w-5 text-primary" strokeWidth={1.75} />
            Perfect 10
          </Link>

          <nav
            aria-label="Perfect 10 sections"
            className="flex items-center gap-0.5 rounded-xl bg-muted/60 p-0.5 ring-1 ring-black/[0.04] dark:ring-white/[0.06]"
          >
            {tabs.map(({ id, to, label, icon: Icon }) => {
              const isActive = active === id;
              return (
                <Link
                  key={id}
                  to={to}
                  className={cn(
                    "inline-flex h-8 items-center gap-1.5 rounded-[0.625rem] px-3 text-sm font-medium transition-colors",
                    isActive
                      ? "bg-background text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  <Icon className="h-3.5 w-3.5" strokeWidth={1.75} />
                  {label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="ml-auto flex flex-wrap items-center gap-2">
          {showLocation ? (
            <Select value={selectedLocationRowId ?? ""} onValueChange={onLocationChange}>
              <SelectTrigger className="h-9 w-[200px]">
                <SelectValue placeholder="Select location" />
              </SelectTrigger>
              <SelectContent>
                {locations.map((l) => (
                  <SelectItem key={l.id} value={l.id}>
                    {l.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : null}
          <NotificationBell module="perfect10" />
          {actions}
        </div>
      </div>
    </div>
  );
}

/** Compact Overview / Calendar links for the live meeting header. */
export function Level10MeetingNavLinks({ className }) {
  return (
    <div className={cn("flex items-center gap-1", className)}>
      <Link to="/level10/overview">
        <Button size="sm" variant="ghost" className="h-8 rounded-lg text-muted-foreground">
          <LayoutDashboard className="mr-1.5 h-3.5 w-3.5" />
          Overview
        </Button>
      </Link>
      <Link to="/level10">
        <Button size="sm" variant="ghost" className="h-8 rounded-lg text-muted-foreground">
          <Calendar className="mr-1.5 h-3.5 w-3.5" />
          Calendar
        </Button>
      </Link>
      <NotificationBell module="perfect10" className="ml-1 h-8 w-8" />
    </div>
  );
}
