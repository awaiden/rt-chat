import { Link } from "@tanstack/react-router";
import { LogOut, Moon, Settings, Sun, Users } from "lucide-react";
import { useTheme } from "next-themes";

import { cn } from "@/lib/utils";
import type { FriendUser } from "./FriendsView";

export interface DmThread {
  friend: FriendUser;
  online?: boolean;
  latestMessage: {
    id: number;
    content: string;
    createdAt: string;
    senderId: string;
  } | null;
}

interface DmSidebarProps {
  threads: DmThread[];
  activeFriendId: string | null;
  pendingFriendCount: number;
  onSelectFriends: () => void;
  onSelectDm: (friendUserId: string) => void;
  currentUser: { id: string; name?: string | null; email?: string | null } | null;
  onSignOut: () => void;
}

function getInitials(name?: string | null): string {
  if (!name) return "?";
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

function formatShortTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export function DmSidebar({
  threads,
  activeFriendId,
  pendingFriendCount,
  onSelectFriends,
  onSelectDm,
  currentUser,
  onSignOut,
}: DmSidebarProps) {
  const { resolvedTheme, setTheme } = useTheme();

  return (
    <aside
      aria-label="Direct Messages"
      className="flex h-full w-60 shrink-0 flex-col border-r border-border bg-card text-card-foreground"
    >
      <div className="flex h-12 shrink-0 items-center border-b border-border px-4">
        <span className="truncate font-semibold">Home</span>
      </div>

      <div className="flex-1 overflow-y-auto px-2 py-3">
        <button
          type="button"
          onClick={onSelectFriends}
          className={cn(
            "mb-4 flex w-full items-center justify-between rounded-md px-2.5 py-2 text-sm font-medium transition-colors",
            activeFriendId === null
              ? "bg-muted text-foreground"
              : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
          )}
        >
          <span className="flex items-center gap-2">
            <Users className="h-4 w-4" />
            <span>Friends</span>
          </span>
          {pendingFriendCount > 0 && (
            <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-destructive px-1.5 text-[11px] font-bold text-destructive-foreground">
              {pendingFriendCount}
            </span>
          )}
        </button>

        <div className="mb-1.5 px-2 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
          Direct Messages
        </div>

        <nav className="space-y-0.5">
          {threads.length === 0 ? (
            <p className="px-2 py-3 text-xs text-muted-foreground">No direct messages yet.</p>
          ) : (
            threads.map((thread) => {
              const isActive = thread.friend.id === activeFriendId;
              return (
                <button
                  key={thread.friend.id}
                  type="button"
                  onClick={() => onSelectDm(thread.friend.id)}
                  className={cn(
                    "flex w-full items-center gap-2.5 rounded-md px-2 py-2 text-left transition-colors",
                    isActive
                      ? "bg-muted text-foreground"
                      : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
                  )}
                >
                  <div className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold text-foreground">
                    {getInitials(thread.friend.name)}
                    <span
                      className={cn(
                        "absolute right-0 bottom-0 h-2.5 w-2.5 rounded-full border-2 border-card",
                        (thread.online ?? thread.friend.online) ? "bg-emerald-500" : "bg-muted-foreground/40",
                      )}
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="truncate text-sm font-medium">{thread.friend.name}</span>
                      {thread.latestMessage && (
                        <span className="shrink-0 text-[10px] text-muted-foreground">
                          {formatShortTime(thread.latestMessage.createdAt)}
                        </span>
                      )}
                    </div>
                    {thread.latestMessage && (
                      <p className="truncate text-xs text-muted-foreground">
                        {thread.latestMessage.content}
                      </p>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </nav>
      </div>

      <div className="flex h-14 shrink-0 items-center justify-between border-t border-border bg-muted/40 px-3">
        <div className="flex min-w-0 items-center gap-2">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
            {getInitials(currentUser?.name ?? currentUser?.email)}
          </div>
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold">{currentUser?.name ?? "User"}</p>
            <p className="truncate text-[11px] text-muted-foreground">{currentUser?.email ?? ""}</p>
          </div>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            title="Toggle theme"
            aria-label="Toggle theme"
            onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
            className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            {resolvedTheme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
          <Link
            to="/account"
            title="Settings"
            aria-label="Settings"
            className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <Settings className="h-4 w-4" />
          </Link>
          <button
            type="button"
            title="Sign out"
            aria-label="Sign out"
            onClick={onSignOut}
            className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-destructive"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </aside>
  );
}
