import { useState, type FormEvent } from "react";
import {
  Check,
  Copy,
  Crown,
  Hash,
  LogOut,
  Pencil,
  RefreshCw,
  Shield,
  ShieldOff,
  Trash2,
  UserMinus,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import type { ChatChannel } from "./ChannelSidebar";
import type { ChatMember } from "./MemberList";
import type { ChatServer } from "./ServerRail";

interface ServerSettingsModalProps {
  server: ChatServer;
  channels: ChatChannel[];
  members: ChatMember[];
  currentUserId: string;
  onClose: () => void;
  onUpdateServer: (input: { name?: string; iconColor?: string }) => Promise<void>;
  onRegenerateInvite: () => Promise<void>;
  onLeaveServer: () => Promise<void>;
  onDeleteServer: () => Promise<void>;
  onUpdateChannel: (channelId: number, input: { name?: string; topic?: string }) => Promise<void>;
  onDeleteChannel: (channelId: number) => Promise<void>;
  onUpdateMemberRole: (userId: string, role: "admin" | "member") => Promise<void>;
  onKickMember: (userId: string) => Promise<void>;
  onTransferOwnership: (newOwnerId: string) => Promise<void>;
}

type SettingsTab = "overview" | "channels" | "members";

const PRESET_COLORS = [
  "#5865F2",
  "#57F287",
  "#FEE75C",
  "#EB459E",
  "#ED4245",
  "#3BA55D",
  "#FAA61A",
  "#9B59B6",
];

export function ServerSettingsModal({
  server,
  channels,
  members,
  currentUserId,
  onClose,
  onUpdateServer,
  onRegenerateInvite,
  onLeaveServer,
  onDeleteServer,
  onUpdateChannel,
  onDeleteChannel,
  onUpdateMemberRole,
  onKickMember,
  onTransferOwnership,
}: ServerSettingsModalProps) {
  const [activeTab, setActiveTab] = useState<SettingsTab>("overview");
  const [name, setName] = useState(server.name);
  const [iconColor, setIconColor] = useState(server.iconColor ?? "");
  const [isSavingOverview, setIsSavingOverview] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const [editingChannelId, setEditingChannelId] = useState<number | null>(null);
  const [editChannelName, setEditChannelName] = useState("");
  const [editChannelTopic, setEditChannelTopic] = useState("");

  const isOwner = server.ownerId === currentUserId;
  const currentMember = members.find((m) => m.userId === currentUserId);
  const canModerate = isOwner || currentMember?.role === "admin";

  async function handleSaveOverview(e: FormEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    setIsSavingOverview(true);
    try {
      await onUpdateServer({
        name: trimmed,
        iconColor: iconColor.trim() || undefined,
      });
    } finally {
      setIsSavingOverview(false);
    }
  }

  async function handleCopyInvite() {
    try {
      await navigator.clipboard.writeText(server.inviteCode);
      toast.success("Invite code copied");
    } catch {
      toast.error("Failed to copy invite code");
    }
  }

  function startEditChannel(channel: ChatChannel) {
    setEditingChannelId(channel.id);
    setEditChannelName(channel.name);
    setEditChannelTopic(channel.topic ?? "");
  }

  async function saveChannelEdit(channelId: number) {
    const trimmed = editChannelName.trim().toLowerCase().replace(/\s+/g, "-");
    if (!trimmed) return;
    await onUpdateChannel(channelId, {
      name: trimmed,
      topic: editChannelTopic.trim() || undefined,
    });
    setEditingChannelId(null);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-xs">
      <div className="flex h-[540px] w-full max-w-2xl overflow-hidden rounded-xl border border-border bg-card text-card-foreground shadow-xl">
        <aside className="flex w-44 shrink-0 flex-col border-r border-border bg-muted/40 p-3">
          <div className="mb-3 px-2 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
            {server.name}
          </div>
          <nav className="space-y-1">
            {(
              [
                { id: "overview", label: "Overview" },
                { id: "channels", label: `Channels (${channels.length})` },
                { id: "members", label: `Members (${members.length})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  "flex w-full items-center rounded-md px-2.5 py-1.5 text-left text-sm font-medium transition-colors",
                  activeTab === tab.id
                    ? "bg-muted text-foreground"
                    : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
                )}
              >
                {tab.label}
              </button>
            ))}
          </nav>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="flex h-12 shrink-0 items-center justify-between border-b border-border px-5">
            <h2 className="text-base font-semibold capitalize">{activeTab}</h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close server settings"
              className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </button>
          </header>

          <div className="flex-1 overflow-y-auto p-5">
            {activeTab === "overview" && (
              <div className="space-y-6">
                <form onSubmit={handleSaveOverview} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="server-settings-name">Server Name</Label>
                    <Input
                      id="server-settings-name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      disabled={!canModerate}
                      required
                    />
                  </div>

                  <div className="space-y-2">
                    <Label>Server Icon Color</Label>
                    <div className="flex flex-wrap items-center gap-2">
                      {PRESET_COLORS.map((color) => (
                        <button
                          key={color}
                          type="button"
                          disabled={!canModerate}
                          onClick={() => setIconColor(color)}
                          style={{ backgroundColor: color }}
                          aria-label={`Select color ${color}`}
                          className={cn(
                            "h-7 w-7 rounded-full border-2 transition-transform hover:scale-105",
                            iconColor === color ? "border-foreground" : "border-transparent",
                          )}
                        />
                      ))}
                      <Input
                        value={iconColor}
                        onChange={(e) => setIconColor(e.target.value)}
                        disabled={!canModerate}
                        placeholder="#5865F2"
                        className="h-8 w-28 text-xs"
                        aria-label="Custom hex color"
                      />
                    </div>
                  </div>

                  {canModerate && (
                    <Button type="submit" disabled={isSavingOverview || !name.trim()}>
                      {isSavingOverview ? "Saving..." : "Save Changes"}
                    </Button>
                  )}
                </form>

                <div className="space-y-2 border-t border-border pt-4">
                  <Label>Invite Code</Label>
                  <div className="flex items-center gap-2">
                    <Input value={server.inviteCode} readOnly className="font-mono text-sm" />
                    <Button type="button" variant="outline" size="icon" onClick={handleCopyInvite} title="Copy">
                      <Copy className="h-4 w-4" />
                    </Button>
                    {canModerate && (
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        onClick={() => void onRegenerateInvite()}
                        title="Regenerate Invite Code"
                      >
                        <RefreshCw className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                </div>

                <div className="border-t border-border pt-4">
                  {isOwner ? (
                    confirmDelete ? (
                      <div className="flex items-center justify-between rounded-lg border border-destructive/40 bg-destructive/10 p-3">
                        <span className="text-sm font-medium text-destructive">
                          Delete {server.name} permanently?
                        </span>
                        <div className="flex gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setConfirmDelete(false)}
                          >
                            Cancel
                          </Button>
                          <Button
                            size="sm"
                            variant="destructive"
                            onClick={() => void onDeleteServer()}
                          >
                            Confirm Delete
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <Button
                        type="button"
                        variant="destructive"
                        onClick={() => setConfirmDelete(true)}
                      >
                        <Trash2 className="mr-1.5 h-4 w-4" />
                        Delete Server
                      </Button>
                    )
                  ) : (
                    <Button
                      type="button"
                      variant="destructive"
                      onClick={() => void onLeaveServer()}
                    >
                      <LogOut className="mr-1.5 h-4 w-4" />
                      Leave Server
                    </Button>
                  )}
                </div>
              </div>
            )}

            {activeTab === "channels" && (
              <div className="space-y-2">
                {channels.map((channel) => {
                  const isEditing = editingChannelId === channel.id;
                  return (
                    <div
                      key={channel.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-border bg-background/60 px-3 py-2.5"
                    >
                      {isEditing ? (
                        <div className="flex flex-1 items-center gap-2">
                          <Input
                            value={editChannelName}
                            onChange={(e) => setEditChannelName(e.target.value)}
                            placeholder="channel-name"
                            className="h-8 text-sm"
                          />
                          <Input
                            value={editChannelTopic}
                            onChange={(e) => setEditChannelTopic(e.target.value)}
                            placeholder="Topic (optional)"
                            className="h-8 text-sm"
                          />
                          <Button
                            size="icon"
                            variant="ghost"
                            onClick={() => void saveChannelEdit(channel.id)}
                          >
                            <Check className="h-4 w-4" />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            onClick={() => setEditingChannelId(null)}
                          >
                            <X className="h-4 w-4" />
                          </Button>
                        </div>
                      ) : (
                        <>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 text-sm font-medium">
                              <Hash className="h-3.5 w-3.5 text-muted-foreground" />
                              <span className="truncate">{channel.name}</span>
                            </div>
                            {channel.topic && (
                              <p className="truncate text-xs text-muted-foreground">{channel.topic}</p>
                            )}
                          </div>
                          {canModerate && (
                            <div className="flex items-center gap-1">
                              <Button
                                size="icon"
                                variant="ghost"
                                onClick={() => startEditChannel(channel)}
                                title="Edit Channel"
                              >
                                <Pencil className="h-4 w-4" />
                              </Button>
                              <Button
                                size="icon"
                                variant="ghost"
                                onClick={() => void onDeleteChannel(channel.id)}
                                title="Delete Channel"
                              >
                                <Trash2 className="h-4 w-4 text-destructive" />
                              </Button>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {activeTab === "members" && (
              <div className="space-y-2">
                {members.map((member) => {
                  const isSelf = member.userId === currentUserId;
                  const canKick =
                    !isSelf &&
                    (isOwner || (currentMember?.role === "admin" && member.role === "member"));

                  return (
                    <div
                      key={member.userId}
                      className="flex items-center justify-between gap-2 rounded-lg border border-border bg-background/60 px-3 py-2.5"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-sm font-medium">
                            {member.user?.name ?? member.userId}
                          </span>
                          <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-semibold uppercase text-muted-foreground">
                            {member.role}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1">
                        {isOwner && !isSelf && (
                          <>
                            <Button
                              size="icon"
                              variant="ghost"
                              onClick={() =>
                                void onUpdateMemberRole(
                                  member.userId,
                                  member.role === "admin" ? "member" : "admin",
                                )
                              }
                              title={member.role === "admin" ? "Demote to Member" : "Promote to Admin"}
                            >
                              {member.role === "admin" ? (
                                <ShieldOff className="h-4 w-4" />
                              ) : (
                                <Shield className="h-4 w-4" />
                              )}
                            </Button>
                            <Button
                              size="icon"
                              variant="ghost"
                              onClick={() => void onTransferOwnership(member.userId)}
                              title="Transfer Ownership"
                            >
                              <Crown className="h-4 w-4 text-amber-500" />
                            </Button>
                          </>
                        )}
                        {canKick && (
                          <Button
                            size="icon"
                            variant="ghost"
                            onClick={() => void onKickMember(member.userId)}
                            title="Kick Member"
                          >
                            <UserMinus className="h-4 w-4 text-destructive" />
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
