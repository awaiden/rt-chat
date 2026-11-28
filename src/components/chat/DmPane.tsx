import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Check, MessageSquare, Pencil, Send, Trash2, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { FriendUser } from "./FriendsView";

export interface DirectMessage {
  id: number;
  senderId: string;
  recipientId: string;
  content: string;
  createdAt: string;
  editedAt?: string | null;
  sender?: {
    id: string;
    name: string;
    image?: string | null;
  } | null;
}

interface DmPaneProps {
  friend: FriendUser | null;
  messages: DirectMessage[];
  currentUserId: string;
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

function isGroupedWithPrevious(prev: DirectMessage | undefined, curr: DirectMessage): boolean {
  if (!prev || prev.senderId !== curr.senderId) return false;
  const diffMs = new Date(curr.createdAt).getTime() - new Date(prev.createdAt).getTime();
  return diffMs >= 0 && diffMs < 5 * 60 * 1000;
}

export function DmPane({
  friend,
  messages,
  currentUserId,
  onSendMessage,
  onEditMessage,
  onDeleteMessage,
  isLoading = false,
  isSending = false,
}: DmPaneProps) {
  const [draft, setDraft] = useState("");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editContent, setEditContent] = useState("");
  const feedEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    feedEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, friend?.id]);

  async function handleSend() {
    const trimmed = draft.trim();
    if (!trimmed || !friend || isSending) return;
    setDraft("");
    await onSendMessage(trimmed);
  }

  function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void handleSend();
    }
  }

  function startEdit(msg: DirectMessage) {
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
        <div className="flex min-w-0 items-center gap-2.5">
          <MessageSquare className="h-5 w-5 shrink-0 text-muted-foreground" />
          <h1 className="truncate font-semibold">{friend ? friend.name : "Direct Message"}</h1>
          {friend && (
            <span
              className={cn(
                "h-2 w-2 rounded-full",
                friend.online ? "bg-emerald-500" : "bg-muted-foreground/40",
              )}
              title={friend.online ? "Online" : "Offline"}
            />
          )}
        </div>
      </header>

      <div className="flex-1 overflow-y-auto px-4 py-4">
        {!friend ? (
          <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
            Select a friend to start messaging.
          </div>
        ) : isLoading ? (
          <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
            Loading messages...
          </div>
        ) : messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-1 text-center">
            <p className="text-base font-semibold">This is the beginning of your conversation with {friend.name}</p>
            <p className="text-sm text-muted-foreground">Say hello!</p>
          </div>
        ) : (
          <div className="space-y-0.5">
            {messages.map((msg, index) => {
              const grouped = isGroupedWithPrevious(messages[index - 1], msg);
              const isAuthor = msg.senderId === currentUserId;
              const isEditing = editingId === msg.id;
              const authorName = msg.sender?.name ?? (isAuthor ? "You" : friend.name);

              return (
                <div
                  key={msg.id}
                  className={cn(
                    "group relative flex gap-3 rounded-md px-2 py-1 hover:bg-muted/40",
                    !grouped && "mt-3 pt-1.5",
                  )}
                >
                  {grouped ? (
                    <div className="w-9 shrink-0 text-right text-[10px] leading-5 text-muted-foreground opacity-0 group-hover:opacity-100">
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

                    {isEditing ? (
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
                        <Button size="icon" variant="ghost" onClick={() => void saveEdit(msg.id)}>
                          <Check className="h-4 w-4" />
                        </Button>
                        <Button size="icon" variant="ghost" onClick={() => setEditingId(null)}>
                          <X className="h-4 w-4" />
                        </Button>
                      </div>
                    ) : (
                      <p className="text-sm break-words whitespace-pre-wrap text-foreground/95">
                        {msg.content}
                        {msg.editedAt && (
                          <span className="ml-1.5 text-[10px] text-muted-foreground">(edited)</span>
                        )}
                      </p>
                    )}
                  </div>

                  {isAuthor && !isEditing && (
                    <div className="absolute top-1 right-2 hidden items-center gap-0.5 rounded-md border border-border bg-card p-0.5 shadow-sm group-hover:flex">
                      <button
                        type="button"
                        title="Edit message"
                        aria-label="Edit message"
                        onClick={() => startEdit(msg)}
                        className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        title="Delete message"
                        aria-label="Delete message"
                        onClick={() => void onDeleteMessage(msg.id)}
                        className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-destructive"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
            <div ref={feedEndRef} />
          </div>
        )}
      </div>

      <div className="shrink-0 border-t border-border p-4">
        <div className="flex items-end gap-2 rounded-lg border border-border bg-card p-2">
          <textarea
            rows={1}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={!friend || isSending}
            placeholder={friend ? `Message @${friend.name}` : "Select a friend"}
            className="max-h-32 min-h-[36px] flex-1 resize-none bg-transparent px-2 py-1.5 text-sm outline-none placeholder:text-muted-foreground disabled:opacity-50"
          />
          <Button
            type="button"
            size="icon"
            disabled={!friend || !draft.trim() || isSending}
            onClick={() => void handleSend()}
            aria-label="Send message"
          >
            <Send className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </main>
  );
}
