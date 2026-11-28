import { useState, type FormEvent } from "react";
import { Check, MessageSquare, ShieldBan, UserCheck, UserPlus, UserX, Users, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export interface FriendUser {
  id: string;
  name: string;
  email: string;
  image?: string | null;
  online?: boolean;
}

export interface FriendEntry {
  friendshipId: number;
  user: FriendUser;
}

export interface FriendRequestEntry {
  friendshipId: number;
  user: FriendUser;
  createdAt?: string;
}

export interface BlockedEntry {
  friendshipId: number;
  user: FriendUser;
}

interface FriendsViewProps {
  friends: FriendEntry[];
  incoming: FriendRequestEntry[];
  outgoing: FriendRequestEntry[];
  blocked: BlockedEntry[];
  onSendRequest: (identifier: string) => Promise<void>;
  onAcceptRequest: (friendshipId: number) => Promise<void>;
  onDeclineRequest: (friendshipId: number) => Promise<void>;
  onCancelRequest: (friendshipId: number) => Promise<void>;
  onRemoveFriend: (friendshipId: number) => Promise<void>;
  onBlockUser: (userId: string) => Promise<void>;
  onUnblockUser: (userId: string) => Promise<void>;
  onOpenDm: (friendUserId: string) => void;
  isSendingRequest?: boolean;
}

type FriendsTab = "online" | "all" | "pending" | "blocked";

function getInitials(name?: string | null): string {
  if (!name) return "?";
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export function FriendsView({
  friends,
  incoming,
  outgoing,
  blocked,
  onSendRequest,
  onAcceptRequest,
  onDeclineRequest,
  onCancelRequest,
  onRemoveFriend,
  onBlockUser,
  onUnblockUser,
  onOpenDm,
  isSendingRequest = false,
}: FriendsViewProps) {
  const [activeTab, setActiveTab] = useState<FriendsTab>("online");
  const [identifier, setIdentifier] = useState("");

  const onlineFriends = friends.filter((f) => f.user.online);
  const pendingCount = incoming.length + outgoing.length;

  async function handleAddFriend(e: FormEvent) {
    e.preventDefault();
    const trimmed = identifier.trim();
    if (!trimmed) return;
    await onSendRequest(trimmed);
    setIdentifier("");
  }

  return (
    <main className="flex min-w-0 flex-1 flex-col bg-background text-foreground">
      <header className="flex h-12 shrink-0 items-center gap-3 border-b border-border px-4">
        <div className="flex items-center gap-2 font-semibold">
          <Users className="h-5 w-5 text-muted-foreground" />
          <span>Friends</span>
        </div>
        <span className="text-border">|</span>
        <nav className="flex items-center gap-1">
          {(
            [
              { id: "online", label: `Online (${onlineFriends.length})` },
              { id: "all", label: `All (${friends.length})` },
              { id: "pending", label: "Pending", badge: pendingCount },
              { id: "blocked", label: `Blocked (${blocked.length})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                "flex items-center gap-1.5 rounded-md px-2.5 py-1 text-sm font-medium transition-colors",
                activeTab === tab.id
                  ? "bg-muted text-foreground"
                  : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
              )}
            >
              <span>{tab.label}</span>
              {"badge" in tab && tab.badge > 0 && (
                <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-bold text-destructive-foreground">
                  {tab.badge}
                </span>
              )}
            </button>
          ))}
        </nav>
      </header>

      <div className="border-b border-border px-6 py-4">
        <form onSubmit={handleAddFriend} className="flex max-w-xl items-center gap-2">
          <Input
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            placeholder="Add a friend by email or display name..."
            aria-label="Add friend by email or name"
          />
          <Button type="submit" disabled={isSendingRequest || !identifier.trim()}>
            <UserPlus className="mr-1.5 h-4 w-4" />
            {isSendingRequest ? "Sending..." : "Send Request"}
          </Button>
        </form>
      </div>

      <div className="flex-1 overflow-y-auto px-6 py-4">
        {(activeTab === "online" || activeTab === "all") && (
          <div className="space-y-2">
            {(activeTab === "online" ? onlineFriends : friends).length === 0 ? (
              <p className="py-12 text-center text-sm text-muted-foreground">
                {activeTab === "online" ? "No friends are currently online." : "No friends yet."}
              </p>
            ) : (
              (activeTab === "online" ? onlineFriends : friends).map((entry) => (
                <div
                  key={entry.friendshipId}
                  className="flex items-center justify-between rounded-lg border border-border bg-card px-4 py-3"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold">
                      {getInitials(entry.user.name)}
                      <span
                        className={cn(
                          "absolute right-0 bottom-0 h-2.5 w-2.5 rounded-full border-2 border-card",
                          entry.user.online ? "bg-emerald-500" : "bg-muted-foreground/40",
                        )}
                      />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{entry.user.name}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {entry.user.online ? "Online" : "Offline"} · {entry.user.email}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => onOpenDm(entry.user.id)}
                      title="Message"
                    >
                      <MessageSquare className="mr-1.5 h-3.5 w-3.5" />
                      Message
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={() => void onRemoveFriend(entry.friendshipId)}
                      title="Remove Friend"
                      aria-label={`Remove ${entry.user.name}`}
                    >
                      <UserX className="h-4 w-4 text-muted-foreground hover:text-destructive" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={() => void onBlockUser(entry.user.id)}
                      title="Block User"
                      aria-label={`Block ${entry.user.name}`}
                    >
                      <ShieldBan className="h-4 w-4 text-muted-foreground hover:text-destructive" />
                    </Button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {activeTab === "pending" && (
          <div className="space-y-6">
            <div>
              <h2 className="mb-2 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                Incoming Requests ({incoming.length})
              </h2>
              {incoming.length === 0 ? (
                <p className="text-sm text-muted-foreground">No incoming friend requests.</p>
              ) : (
                <div className="space-y-2">
                  {incoming.map((req) => (
                    <div
                      key={req.friendshipId}
                      className="flex items-center justify-between rounded-lg border border-border bg-card px-4 py-3"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold">
                          {getInitials(req.user.name)}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">{req.user.name}</p>
                          <p className="truncate text-xs text-muted-foreground">{req.user.email}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Button
                          size="sm"
                          onClick={() => void onAcceptRequest(req.friendshipId)}
                          title="Accept"
                        >
                          <Check className="mr-1 h-3.5 w-3.5" />
                          Accept
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => void onDeclineRequest(req.friendshipId)}
                          title="Decline"
                        >
                          <X className="mr-1 h-3.5 w-3.5" />
                          Decline
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          onClick={() => void onBlockUser(req.user.id)}
                          title="Block User"
                        >
                          <ShieldBan className="h-4 w-4 text-muted-foreground hover:text-destructive" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <h2 className="mb-2 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                Outgoing Requests ({outgoing.length})
              </h2>
              {outgoing.length === 0 ? (
                <p className="text-sm text-muted-foreground">No outgoing friend requests.</p>
              ) : (
                <div className="space-y-2">
                  {outgoing.map((req) => (
                    <div
                      key={req.friendshipId}
                      className="flex items-center justify-between rounded-lg border border-border bg-card px-4 py-3"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold">
                          {getInitials(req.user.name)}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">{req.user.name}</p>
                          <p className="truncate text-xs text-muted-foreground">
                            Outgoing request · {req.user.email}
                          </p>
                        </div>
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => void onCancelRequest(req.friendshipId)}
                      >
                        Cancel
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === "blocked" && (
          <div className="space-y-2">
            {blocked.length === 0 ? (
              <p className="py-12 text-center text-sm text-muted-foreground">No blocked users.</p>
            ) : (
              blocked.map((entry) => (
                <div
                  key={entry.friendshipId}
                  className="flex items-center justify-between rounded-lg border border-border bg-card px-4 py-3"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold">
                      {getInitials(entry.user.name)}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{entry.user.name}</p>
                      <p className="truncate text-xs text-muted-foreground">{entry.user.email}</p>
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => void onUnblockUser(entry.user.id)}
                  >
                    <UserCheck className="mr-1.5 h-3.5 w-3.5" />
                    Unblock
                  </Button>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </main>
  );
}
