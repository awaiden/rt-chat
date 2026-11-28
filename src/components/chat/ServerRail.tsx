import { useState, type FormEvent } from "react";
import { Compass, MessageCircle, Plus, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

export interface ChatServer {
  id: number;
  name: string;
  iconUrl?: string | null;
  iconColor?: string | null;
  inviteCode: string;
  ownerId: string;
}

interface ServerRailProps {
  servers: ChatServer[];
  activeServerId: number | null;
  onSelectHome: () => void;
  onSelectServer: (serverId: number) => void;
  onCreateServer: (input: { name: string }) => Promise<void>;
  onJoinServer: (inviteCode: string) => Promise<void>;
  pendingFriendCount?: number;
  isCreating?: boolean;
  isJoining?: boolean;
}

function getInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export function ServerRail({
  servers,
  activeServerId,
  onSelectHome,
  onSelectServer,
  onCreateServer,
  onJoinServer,
  pendingFriendCount = 0,
  isCreating = false,
  isJoining = false,
}: ServerRailProps) {
  const [modal, setModal] = useState<"create" | "join" | null>(null);
  const [serverName, setServerName] = useState("");
  const [inviteCode, setInviteCode] = useState("");

  async function handleCreateSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmed = serverName.trim();
    if (!trimmed) return;
    await onCreateServer({ name: trimmed });
    setServerName("");
    setModal(null);
  }

  async function handleJoinSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmed = inviteCode.trim();
    if (!trimmed) return;
    await onJoinServer(trimmed);
    setInviteCode("");
    setModal(null);
  }

  return (
    <>
      <aside
        aria-label="Servers"
        className="flex h-full w-[72px] shrink-0 flex-col items-center gap-2 overflow-y-auto border-r border-border bg-muted/60 py-3"
      >
        <div className="group relative flex w-full items-center justify-center">
          <span
            className={cn(
              "absolute left-0 w-1 rounded-r-full bg-foreground transition-all",
              activeServerId === null ? "h-9" : "h-0 group-hover:h-5",
            )}
          />
          <button
            type="button"
            title="Friends & Direct Messages"
            aria-label="Friends & Direct Messages"
            aria-pressed={activeServerId === null}
            onClick={onSelectHome}
            className={cn(
              "relative flex h-12 w-12 items-center justify-center transition-all",
              activeServerId === null
                ? "rounded-2xl bg-primary text-primary-foreground"
                : "rounded-3xl bg-card text-foreground hover:rounded-2xl hover:bg-primary hover:text-primary-foreground",
            )}
          >
            <MessageCircle className="h-5 w-5" />
            {pendingFriendCount > 0 && (
              <span className="absolute -right-1 -bottom-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-destructive px-1 text-[11px] font-bold text-destructive-foreground">
                {pendingFriendCount > 99 ? "99+" : pendingFriendCount}
              </span>
            )}
          </button>
        </div>

        <div className="my-1 h-px w-8 bg-border" />

        {servers.map((server) => {
          const isActive = server.id === activeServerId;
          return (
            <div key={server.id} className="group relative flex w-full items-center justify-center">
              <span
                className={cn(
                  "absolute left-0 w-1 rounded-r-full bg-foreground transition-all",
                  isActive ? "h-9" : "h-0 group-hover:h-5",
                )}
              />
              <button
                type="button"
                title={server.name}
                aria-label={server.name}
                aria-pressed={isActive}
                onClick={() => onSelectServer(server.id)}
                style={
                  !server.iconUrl && server.iconColor
                    ? { backgroundColor: server.iconColor }
                    : undefined
                }
                className={cn(
                  "flex h-12 w-12 items-center justify-center text-sm font-semibold transition-all",
                  isActive
                    ? "rounded-2xl bg-primary text-primary-foreground"
                    : "rounded-3xl bg-card text-foreground hover:rounded-2xl hover:bg-primary hover:text-primary-foreground",
                  !server.iconUrl && server.iconColor && "text-white",
                )}
              >
                {server.iconUrl ? (
                  <img
                    src={server.iconUrl}
                    alt={server.name}
                    className="h-full w-full rounded-[inherit] object-cover"
                  />
                ) : (
                  getInitials(server.name)
                )}
              </button>
            </div>
          );
        })}

        <div className="my-1 h-px w-8 bg-border" />

        <button
          type="button"
          title="Create Server"
          aria-label="Create Server"
          onClick={() => setModal("create")}
          className="flex h-12 w-12 items-center justify-center rounded-3xl bg-card text-foreground transition-all hover:rounded-2xl hover:bg-primary hover:text-primary-foreground"
        >
          <Plus className="h-5 w-5" />
        </button>

        <button
          type="button"
          title="Join Server"
          aria-label="Join Server"
          onClick={() => setModal("join")}
          className="flex h-12 w-12 items-center justify-center rounded-3xl bg-card text-foreground transition-all hover:rounded-2xl hover:bg-primary hover:text-primary-foreground"
        >
          <Compass className="h-5 w-5" />
        </button>
      </aside>

      {modal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-xl border border-border bg-card p-6 text-card-foreground shadow-lg">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-semibold">
                {modal === "create" ? "Create a Server" : "Join a Server"}
              </h2>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setModal(null)}
                className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {modal === "create" ? (
              <form onSubmit={handleCreateSubmit} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="server-name">Server Name</Label>
                  <Input
                    id="server-name"
                    value={serverName}
                    onChange={(e) => setServerName(e.target.value)}
                    placeholder="My Awesome Server"
                    autoFocus
                    required
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <Button type="button" variant="outline" onClick={() => setModal(null)}>
                    Cancel
                  </Button>
                  <Button type="submit" disabled={isCreating || !serverName.trim()}>
                    {isCreating ? "Creating..." : "Create"}
                  </Button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleJoinSubmit} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="invite-code">Invite Code</Label>
                  <Input
                    id="invite-code"
                    value={inviteCode}
                    onChange={(e) => setInviteCode(e.target.value)}
                    placeholder="Paste invite code"
                    autoFocus
                    required
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <Button type="button" variant="outline" onClick={() => setModal(null)}>
                    Cancel
                  </Button>
                  <Button type="submit" disabled={isJoining || !inviteCode.trim()}>
                    {isJoining ? "Joining..." : "Join Server"}
                  </Button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
}
