import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Check, Hash, Pencil, Send, Trash2, Users, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { ChatChannel } from "./ChannelSidebar";

export interface ChatMessage {
  id: number;
  channelId: number;
  authorId: string;
  content: string;
  createdAt: string;
  updatedAt?: string | null;
  author?: {
    id: string;
    name: string;
    image?: string | null;
  } | null;
}

interface ChatPaneProps {
  channel: ChatChannel | null;
  messages: ChatMessage[];
  currentUserId: string;
  canModerate: boolean;
  showMemberList: boolean;
  onToggleMemberList: () => void;
  onSendMessage: (content: string) => Promise<void>;
  onEditMessage: (messageId: number, content: string) => Promise<void>;
  onDeleteMessage: (messageId: number) => Promise<void>;
  isLoading?: boolean;
  isSending?: boolean;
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

function formatTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function isGroupedWithPrevious(prev: ChatMessage | undefined, curr: ChatMessage): boolean {
  if (!prev || prev.authorId !== curr.authorId) return false;
  const diffMs = new Date(curr.createdAt).getTime() - new Date(prev.createdAt).getTime();
  return diffMs >= 0 && diffMs < 5 * 60 * 1000;
}

export function ChatPane({
  channel,
  messages,
  currentUserId,
  canModerate,
  showMemberList,
  onToggleMemberList,
  onSendMessage,
  onEditMessage,
  onDeleteMessage,
  isLoading = false,
  isSending = false,
}: ChatPaneProps) {
  const [draft, setDraft] = useState("");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editContent, setEditContent] = useState("");
  const feedEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    feedEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, channel?.id]);

  async function handleSend() {
    const trimmed = draft.trim();
    if (!trimmed || !channel || isSending) return;
    setDraft("");
    await onSendMessage(trimmed);
  }

  function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void handleSend();
    }
  }

  function startEdit(msg: ChatMessage) {
    setEditingId(msg.id);
    setEditContent(msg.content);
  }

  async function saveEdit(messageId: number) {
    const trimmed = editContent.trim();
    if (!trimmed) return;
    await onEditMessage(messageId, trimmed);
    setEditingId(null);
    setEditContent("");
  }

  return (
    <main className="flex min-w-0 flex-1 flex-col bg-background text-foreground">
      <header className="flex h-12 shrink-0 items-center justify-between border-b border-border px-4">
        <div className="flex min-w-0 items-center gap-2">
          <Hash className="h-5 w-5 shrink-0 text-muted-foreground" />
          <h1 className="truncate font-semibold">{channel ? channel.name : "No Channel Selected"}</h1>
          {channel?.topic && (
            <>
              <span className="text-border">|</span>
              <p className="truncate text-sm text-muted-foreground">{channel.topic}</p>
            </>
          )}
        </div>

        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-label="Toggle member list"
          aria-pressed={showMemberList}
          onClick={onToggleMemberList}
          className={cn(showMemberList && "bg-muted text-foreground")}
        >
          <Users className="h-4 w-4" />
        </Button>
      </header>

      <div className="flex-1 overflow-y-auto px-4 py-4">
        {!channel ? (
          <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
            Select a channel to view messages.
          </div>
        ) : isLoading ? (
          <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
            Loading messages...
          </div>
        ) : messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-1 text-center">
            <p className="text-base font-semibold">Welcome to #{channel.name}</p>
            <p className="text-sm text-muted-foreground">
              This is the start of the #{channel.name} channel.
            </p>
          </div>
        ) : (
          <div className="space-y-0.5">
            {messages.map((msg, idx) => {
              const grouped = isGroupedWithPrevious(messages[idx - 1], msg);
              const isAuthor = msg.authorId === currentUserId;
              const canDelete = isAuthor || canModerate;
              const isEdited = Boolean(msg.updatedAt && msg.updatedAt !== msg.createdAt);
              const authorName = msg.author?.name ?? "Unknown";

              return (
                <div
                  key={msg.id}
                  className={cn(
                    "group relative flex items-start gap-3 rounded-md px-2 py-1 hover:bg-muted/50",
                    !grouped && "mt-3 pt-1",
                  )}
                >
                  {grouped ? (
                    <div className="w-9 shrink-0 pt-0.5 text-right text-[10px] text-muted-foreground opacity-0 group-hover:opacity-100">
                      {formatTime(msg.createdAt)}
                    </div>
                  ) : (
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/15 text-xs font-semibold text-primary">
                      {getInitials(authorName)}
                    </div>
                  )}

                  <div className="min-w-0 flex-1">
                    {!grouped && (
                      <div className="flex items-baseline gap-2">
                        <span className="text-sm font-semibold">{authorName}</span>
                        <span className="text-xs text-muted-foreground">
                          {formatTime(msg.createdAt)}
                        </span>
                      </div>
                    )}

                    {editingId === msg.id ? (
                      <div className="mt-1 flex items-center gap-2">
                        <Input
                          value={editContent}
                          onChange={(e) => setEditContent(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              void saveEdit(msg.id);
                            } else if (e.key === "Escape") {
                              setEditingId(null);
                            }
                          }}
                          autoFocus
                          className="h-8 text-sm"
                        />
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          aria-label="Save edit"
                          onClick={() => void saveEdit(msg.id)}
                        >
                          <Check className="h-4 w-4" />
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          aria-label="Cancel edit"
                          onClick={() => setEditingId(null)}
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      </div>
                    ) : (
                      <p className="text-sm break-words whitespace-pre-wrap">
                        {msg.content}
                        {isEdited && (
                          <span className="ml-1.5 text-[11px] text-muted-foreground">(edited)</span>
                        )}
                      </p>
                    )}
                  </div>

                  {(isAuthor || canDelete) && editingId !== msg.id && (
                    <div className="absolute -top-2 right-2 hidden items-center gap-0.5 rounded-md border border-border bg-card p-0.5 shadow-xs group-hover:flex">
                      {isAuthor && (
                        <button
                          type="button"
                          title="Edit message"
                          aria-label="Edit message"
                          onClick={() => startEdit(msg)}
                          className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                      )}
                      {canDelete && (
                        <button
                          type="button"
                          title="Delete message"
                          aria-label="Delete message"
                          onClick={() => void onDeleteMessage(msg.id)}
                          className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-destructive"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
            <div ref={feedEndRef} />
          </div>
        )}
      </div>

      {channel && (
        <div className="shrink-0 px-4 pb-4">
          <div className="flex items-end gap-2 rounded-lg border border-border bg-card p-2">
            <textarea
              rows={1}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={`Message #${channel.name}`}
              aria-label={`Message #${channel.name}`}
              className="max-h-36 min-h-9 flex-1 resize-none bg-transparent px-2 py-1.5 text-sm outline-none placeholder:text-muted-foreground"
            />
            <Button
              type="button"
              size="sm"
              aria-label="Send message"
              disabled={!draft.trim() || isSending}
              onClick={() => void handleSend()}
            >
              <Send className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}
    </main>
  );
}
