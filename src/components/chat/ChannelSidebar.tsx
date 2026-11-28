import { useState, type FormEvent } from "react";
import { Link } from "@tanstack/react-router";
import { Copy, Hash, LogOut, Moon, Plus, Settings, Sun, X } from "lucide-react";
import { useTheme } from "next-themes";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import type { ChatServer } from "./ServerRail";

export interface ChatChannel {
  id: number;
  serverId: number;
  name: string;
  topic?: string | null;
}

interface ChannelSidebarProps {
  server: ChatServer | null;
  channels: ChatChannel[];
  activeChannelId: number | null;
  onSelectChannel: (channelId: number) => void;
  onCreateChannel: (input: { name: string; topic?: string }) => Promise<void>;
  onOpenSettings?: () => void;
  isCreatingChannel?: boolean;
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

export function ChannelSidebar({
  server,
  channels,
  activeChannelId,
  onSelectChannel,
  onCreateChannel,
  onOpenSettings,
  isCreatingChannel = false,
  currentUser,
  onSignOut,
}: ChannelSidebarProps) {
  const { resolvedTheme, setTheme } = useTheme();
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [channelName, setChannelName] = useState("");
  const [channelTopic, setChannelTopic] = useState("");

  async function handleCopyInvite() {
    if (!server?.inviteCode) return;
    try {
      await navigator.clipboard.writeText(server.inviteCode);
      toast.success("Invite code copied");
    } catch {
      toast.error("Failed to copy invite code");
    }
  }

  async function handleCreateSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmed = channelName.trim().toLowerCase().replace(/\s+/g, "-");
    if (!trimmed) return;
    await onCreateChannel({
      name: trimmed,
      topic: channelTopic.trim() || undefined,
    });
    setChannelName("");
    setChannelTopic("");
    setShowCreateModal(false);
  }

  return (
    <>
      <aside
        aria-label="Channels"
        className="flex h-full w-60 shrink-0 flex-col border-r border-border bg-card text-card-foreground"
      >
        <div className="flex h-12 shrink-0 items-center justify-between border-b border-border px-4">
          <span className="truncate font-semibold">{server ? server.name : "Select a Server"}</span>
          {server && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                title="Copy Invite Code"
                aria-label="Copy Invite Code"
                onClick={handleCopyInvite}
                className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <Copy className="h-4 w-4" />
              </button>
              {onOpenSettings && (
                <button
                  type="button"
                  title="Server Settings"
                  aria-label="Server Settings"
                  onClick={onOpenSettings}
                  className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  <Settings className="h-4 w-4" />
                </button>
              )}
            </div>
          )}
        </div>

        <div className="flex-1 overflow-y-auto px-2 py-3">
          {server ? (
            <>
              <div className="mb-1 flex items-center justify-between px-2 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                <span>Text Channels</span>
                <button
                  type="button"
                  title="Create Channel"
                  aria-label="Create Channel"
                  onClick={() => setShowCreateModal(true)}
                  className="rounded p-0.5 hover:bg-muted hover:text-foreground"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>

              <nav className="space-y-0.5">
                {channels.map((channel) => {
                  const isActive = channel.id === activeChannelId;
                  return (
                    <button
                      key={channel.id}
                      type="button"
                      onClick={() => onSelectChannel(channel.id)}
                      className={cn(
                        "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm transition-colors",
                        isActive
                          ? "bg-muted font-medium text-foreground"
                          : "text-muted-foreground hover:bg-muted/50 hover:text-foreground",
                      )}
                    >
                      <Hash className="h-4 w-4 shrink-0 text-muted-foreground" />
                      <span className="truncate">{channel.name}</span>
                    </button>
                  );
                })}
              </nav>
            </>
          ) : (
            <p className="px-2 text-sm text-muted-foreground">
              Create or join a server to start chatting.
            </p>
          )}
        </div>

        <div className="flex h-14 shrink-0 items-center justify-between border-t border-border bg-muted/40 px-2">
          <div className="flex min-w-0 items-center gap-2">
            <div className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
              {getInitials(currentUser?.name ?? currentUser?.email)}
              <span className="absolute -right-0.5 -bottom-0.5 h-2.5 w-2.5 rounded-full border-2 border-card bg-emerald-500" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">
                {currentUser?.name ?? currentUser?.email ?? "User"}
              </p>
              <p className="truncate text-xs text-muted-foreground">Online</p>
            </div>
          </div>

          <div className="flex items-center gap-0.5">
            <button
              type="button"
              title="Toggle theme"
              aria-label="Toggle theme"
              onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
              className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              {resolvedTheme === "dark" ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>
            <Link
              to="/account"
              title="Account settings"
              aria-label="Account settings"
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

      {showCreateModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-xl border border-border bg-card p-6 text-card-foreground shadow-lg">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-semibold">Create Channel</h2>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setShowCreateModal(false)}
                className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="channel-name">Channel Name</Label>
                <Input
                  id="channel-name"
                  value={channelName}
                  onChange={(e) => setChannelName(e.target.value)}
                  placeholder="general"
                  autoFocus
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="channel-topic">Topic (optional)</Label>
                <Input
                  id="channel-topic"
                  value={channelTopic}
                  onChange={(e) => setChannelTopic(e.target.value)}
                  placeholder="What is this channel about?"
                />
              </div>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setShowCreateModal(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={isCreatingChannel || !channelName.trim()}>
                  {isCreatingChannel ? "Creating..." : "Create Channel"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
