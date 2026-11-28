import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";

import { ChannelSidebar, type ChatChannel } from "@/components/chat/ChannelSidebar";
import { ChatPane, type ChatMessage } from "@/components/chat/ChatPane";
import { DmPane, type DirectMessage } from "@/components/chat/DmPane";
import { DmSidebar, type DmThread } from "@/components/chat/DmSidebar";
import {
  FriendsView,
  type BlockedEntry,
  type FriendEntry,
  type FriendRequestEntry,
} from "@/components/chat/FriendsView";
import { MemberList, type ChatMember } from "@/components/chat/MemberList";
import { ServerRail, type ChatServer } from "@/components/chat/ServerRail";
import { ServerSettingsModal } from "@/components/chat/ServerSettingsModal";
import { api } from "@/lib/api";
import { signOut, useSession } from "@/lib/auth-client";

export const Route = createFileRoute("/_authenticated/chat")({
  component: ChatPage,
});

function ChatPage() {
  const { data: session } = useSession();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const currentUserId = session?.user?.id ?? "";
  const [isHomeMode, setIsHomeMode] = useState(false);
  const [activeDmUserId, setActiveDmUserId] = useState<string | null>(null);
  const [selectedServerId, setSelectedServerId] = useState<number | null>(null);
  const [selectedChannelId, setSelectedChannelId] = useState<number | null>(null);
  const [showMemberList, setShowMemberList] = useState(true);
  const [showServerSettings, setShowServerSettings] = useState(false);

  const serversQuery = useQuery({
    queryKey: ["chat", "servers"],
    queryFn: async () => {
      const res = await api.api.chat.servers.$get();
      if (!res.ok) throw new Error("Failed to load servers");
      const data = await res.json();
      return data.servers as ChatServer[];
    },
  });

  const servers = serversQuery.data ?? [];
  const activeServerId = isHomeMode
    ? null
    : selectedServerId && servers.some((s) => s.id === selectedServerId)
      ? selectedServerId
      : (servers[0]?.id ?? null);
  const activeServer = servers.find((s) => s.id === activeServerId) ?? null;

  const friendsQuery = useQuery({
    queryKey: ["friends", "list"],
    queryFn: async () => {
      const res = await api.api.friends.$get();
      if (!res.ok) throw new Error("Failed to load friends");
      return (await res.json()) as {
        friends: FriendEntry[];
        incoming: FriendRequestEntry[];
        outgoing: FriendRequestEntry[];
        blocked: BlockedEntry[];
      };
    },
  });

  const dmThreadsQuery = useQuery({
    queryKey: ["friends", "dms"],
    queryFn: async () => {
      const res = await api.api.friends.dms.$get();
      if (!res.ok) throw new Error("Failed to load DM threads");
      const data = await res.json();
      return data.threads as DmThread[];
    },
  });

  const dmMessagesQuery = useQuery({
    queryKey: ["friends", "messages", activeDmUserId],
    enabled: isHomeMode && activeDmUserId !== null,
    queryFn: async () => {
      const res = await api.api.friends[":friendUserId"].messages.$get({
        param: { friendUserId: activeDmUserId! },
      });
      if (!res.ok) throw new Error("Failed to load direct messages");
      const data = await res.json();
      return data.messages as DirectMessage[];
    },
  });

  const channelsQuery = useQuery({
    queryKey: ["chat", "channels", activeServerId],
    enabled: activeServerId !== null,
    queryFn: async () => {
      const res = await api.api.chat.servers[":serverId"].channels.$get({
        param: { serverId: String(activeServerId) },
      });
      if (!res.ok) throw new Error("Failed to load channels");
      const data = await res.json();
      return data.channels as ChatChannel[];
    },
  });

  const channels = channelsQuery.data ?? [];
  const activeChannelId =
    selectedChannelId && channels.some((c) => c.id === selectedChannelId)
      ? selectedChannelId
      : (channels[0]?.id ?? null);
  const activeChannel = channels.find((c) => c.id === activeChannelId) ?? null;

  const messagesQuery = useQuery({
    queryKey: ["chat", "messages", activeChannelId],
    enabled: activeChannelId !== null,
    queryFn: async () => {
      const res = await api.api.chat.channels[":channelId"].messages.$get({
        param: { channelId: String(activeChannelId) },
        query: {},
      });
      if (!res.ok) throw new Error("Failed to load messages");
      const data = await res.json();
      return data.messages as ChatMessage[];
    },
  });

  const membersQuery = useQuery({
    queryKey: ["chat", "members", activeServerId],
    enabled: activeServerId !== null,
    queryFn: async () => {
      const res = await api.api.chat.servers[":serverId"].members.$get({
        param: { serverId: String(activeServerId) },
      });
      if (!res.ok) throw new Error("Failed to load members");
      const data = await res.json();
      return data.members as ChatMember[];
    },
  });

  useEffect(() => {
    const es = new EventSource("/api/chat/events");

    es.addEventListener("message:created", (event) => {
      const msg = JSON.parse((event as MessageEvent<string>).data) as ChatMessage;
      queryClient.setQueryData<ChatMessage[]>(["chat", "messages", msg.channelId], (old) => {
        if (!old) return [msg];
        if (old.some((m) => m.id === msg.id)) return old;
        return [...old, msg];
      });
    });

    es.addEventListener("message:updated", (event) => {
      const msg = JSON.parse((event as MessageEvent<string>).data) as ChatMessage;
      queryClient.setQueryData<ChatMessage[]>(["chat", "messages", msg.channelId], (old) =>
        old ? old.map((m) => (m.id === msg.id ? msg : m)) : old,
      );
    });

    es.addEventListener("message:deleted", (event) => {
      const payload = JSON.parse((event as MessageEvent<string>).data) as {
        messageId: number;
        channelId: number;
      };
      queryClient.setQueryData<ChatMessage[]>(["chat", "messages", payload.channelId], (old) =>
        old ? old.filter((m) => m.id !== payload.messageId) : old,
      );
    });

    es.addEventListener("channel:created", (event) => {
      const channel = JSON.parse((event as MessageEvent<string>).data) as ChatChannel;
      queryClient.setQueryData<ChatChannel[]>(["chat", "channels", channel.serverId], (old) => {
        if (!old) return [channel];
        if (old.some((c) => c.id === channel.id)) return old;
        return [...old, channel];
      });
    });

    es.addEventListener("channel:deleted", (event) => {
      const payload = JSON.parse((event as MessageEvent<string>).data) as {
        channelId: number;
        serverId: number;
      };
      queryClient.setQueryData<ChatChannel[]>(["chat", "channels", payload.serverId], (old) =>
        old ? old.filter((c) => c.id !== payload.channelId) : old,
      );
    });

    es.addEventListener("member:joined", (event) => {
      const payload = JSON.parse((event as MessageEvent<string>).data) as { serverId: number };
      void queryClient.invalidateQueries({ queryKey: ["chat", "members", payload.serverId] });
    });

    es.addEventListener("presence:updated", (event) => {
      const payload = JSON.parse((event as MessageEvent<string>).data) as {
        userId: string;
        online: boolean;
      };
      queryClient.setQueriesData<ChatMember[]>({ queryKey: ["chat", "members"] }, (old) =>
        old
          ? old.map((m) => (m.userId === payload.userId ? { ...m, online: payload.online } : m))
          : old,
      );
      void queryClient.invalidateQueries({ queryKey: ["friends"] });
    });

    es.addEventListener("dm:created", (event) => {
      const msg = JSON.parse((event as MessageEvent<string>).data) as DirectMessage;
      const otherId = msg.senderId === currentUserId ? msg.recipientId : msg.senderId;
      queryClient.setQueryData<DirectMessage[]>(["friends", "messages", otherId], (old) => {
        if (!old) return [msg];
        if (old.some((m) => m.id === msg.id)) return old;
        return [...old, msg];
      });
      void queryClient.invalidateQueries({ queryKey: ["friends", "dms"] });
    });

    es.addEventListener("dm:updated", (event) => {
      const msg = JSON.parse((event as MessageEvent<string>).data) as DirectMessage;
      const otherId = msg.senderId === currentUserId ? msg.recipientId : msg.senderId;
      queryClient.setQueryData<DirectMessage[]>(["friends", "messages", otherId], (old) =>
        old ? old.map((m) => (m.id === msg.id ? msg : m)) : old,
      );
      void queryClient.invalidateQueries({ queryKey: ["friends", "dms"] });
    });

    es.addEventListener("dm:deleted", (event) => {
      const payload = JSON.parse((event as MessageEvent<string>).data) as {
        messageId: number;
        senderId: string;
        recipientId: string;
      };
      const otherId = payload.senderId === currentUserId ? payload.recipientId : payload.senderId;
      queryClient.setQueryData<DirectMessage[]>(["friends", "messages", otherId], (old) =>
        old ? old.filter((m) => m.id !== payload.messageId) : old,
      );
      void queryClient.invalidateQueries({ queryKey: ["friends", "dms"] });
    });

    es.addEventListener("friend:request", () => {
      void queryClient.invalidateQueries({ queryKey: ["friends", "list"] });
    });

    es.addEventListener("friend:updated", () => {
      void queryClient.invalidateQueries({ queryKey: ["friends"] });
    });

    es.addEventListener("friend:removed", () => {
      void queryClient.invalidateQueries({ queryKey: ["friends"] });
    });

    es.addEventListener("server:updated", (event) => {
      const server = JSON.parse((event as MessageEvent<string>).data) as ChatServer;
      queryClient.setQueryData<ChatServer[]>(["chat", "servers"], (old) =>
        old ? old.map((s) => (s.id === server.id ? { ...s, ...server } : s)) : old,
      );
    });

    es.addEventListener("server:deleted", (event) => {
      const payload = JSON.parse((event as MessageEvent<string>).data) as { serverId: number };
      queryClient.setQueryData<ChatServer[]>(["chat", "servers"], (old) =>
        old ? old.filter((s) => s.id !== payload.serverId) : old,
      );
      setShowServerSettings(false);
    });

    es.addEventListener("channel:updated", (event) => {
      const channel = JSON.parse((event as MessageEvent<string>).data) as ChatChannel;
      queryClient.setQueryData<ChatChannel[]>(["chat", "channels", channel.serverId], (old) =>
        old ? old.map((c) => (c.id === channel.id ? channel : c)) : old,
      );
    });

    es.addEventListener("member:updated", (event) => {
      const payload = JSON.parse((event as MessageEvent<string>).data) as { serverId: number };
      void queryClient.invalidateQueries({ queryKey: ["chat", "members", payload.serverId] });
    });

    es.addEventListener("member:removed", (event) => {
      const payload = JSON.parse((event as MessageEvent<string>).data) as {
        serverId: number;
        userId: string;
      };
      if (payload.userId === currentUserId) {
        void queryClient.invalidateQueries({ queryKey: ["chat", "servers"] });
        setShowServerSettings(false);
      } else {
        void queryClient.invalidateQueries({ queryKey: ["chat", "members", payload.serverId] });
      }
    });

    return () => {
      es.close();
    };
  }, [queryClient, currentUserId]);

  const createServerMutation = useMutation({
    mutationFn: async (input: { name: string }) => {
      const res = await api.api.chat.servers.$post({ json: input });
      if (!res.ok) throw new Error("Failed to create server");
      return res.json();
    },
    onSuccess: (data) => {
      void queryClient.invalidateQueries({ queryKey: ["chat", "servers"] });
      setSelectedServerId(data.server.id);
      setSelectedChannelId(data.channel.id);
      toast.success(`Created ${data.server.name}`);
    },
    onError: () => toast.error("Failed to create server"),
  });

  const joinServerMutation = useMutation({
    mutationFn: async (inviteCode: string) => {
      const res = await api.api.chat.servers.join.$post({ json: { inviteCode } });
      if (!res.ok) throw new Error("Invalid invite code");
      return res.json();
    },
    onSuccess: (data) => {
      void queryClient.invalidateQueries({ queryKey: ["chat", "servers"] });
      setSelectedServerId(data.server.id);
      setSelectedChannelId(null);
      toast.success(`Joined ${data.server.name}`);
    },
    onError: () => toast.error("Failed to join server"),
  });

  const createChannelMutation = useMutation({
    mutationFn: async (input: { name: string; topic?: string }) => {
      if (activeServerId === null) throw new Error("No server selected");
      const res = await api.api.chat.servers[":serverId"].channels.$post({
        param: { serverId: String(activeServerId) },
        json: input,
      });
      if (!res.ok) throw new Error("Failed to create channel");
      return res.json();
    },
    onSuccess: (data) => {
      void queryClient.invalidateQueries({ queryKey: ["chat", "channels", activeServerId] });
      setSelectedChannelId(data.channel.id);
      toast.success(`Created #${data.channel.name}`);
    },
    onError: () => toast.error("Failed to create channel"),
  });

  const sendMessageMutation = useMutation({
    mutationFn: async (content: string) => {
      if (activeChannelId === null) throw new Error("No channel selected");
      const res = await api.api.chat.channels[":channelId"].messages.$post({
        param: { channelId: String(activeChannelId) },
        json: { content },
      });
      if (!res.ok) throw new Error("Failed to send message");
      return res.json();
    },
    onError: () => toast.error("Failed to send message"),
  });

  const editMessageMutation = useMutation({
    mutationFn: async ({ messageId, content }: { messageId: number; content: string }) => {
      const res = await api.api.chat.messages[":messageId"].$patch({
        param: { messageId: String(messageId) },
        json: { content },
      });
      if (!res.ok) throw new Error("Failed to edit message");
      return res.json();
    },
    onError: () => toast.error("Failed to edit message"),
  });

  const deleteMessageMutation = useMutation({
    mutationFn: async (messageId: number) => {
      const res = await api.api.chat.messages[":messageId"].$delete({
        param: { messageId: String(messageId) },
      });
      if (!res.ok) throw new Error("Failed to delete message");
      return res.json();
    },
    onError: () => toast.error("Failed to delete message"),
  });

  const sendFriendRequestMutation = useMutation({
    mutationFn: async (identifier: string) => {
      const res = await api.api.friends.requests.$post({ json: { identifier } });
      if (!res.ok) throw new Error("Failed to send friend request");
      return res.json();
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["friends", "list"] });
      toast.success("Friend request sent");
    },
    onError: () => toast.error("Failed to send friend request"),
  });

  const sendDmMutation = useMutation({
    mutationFn: async (content: string) => {
      if (!activeDmUserId) throw new Error("No friend selected");
      const res = await api.api.friends[":friendUserId"].messages.$post({
        param: { friendUserId: activeDmUserId },
        json: { content },
      });
      if (!res.ok) throw new Error("Failed to send DM");
      return res.json();
    },
    onError: () => toast.error("Failed to send message"),
  });

  const editDmMutation = useMutation({
    mutationFn: async ({ messageId, content }: { messageId: number; content: string }) => {
      const res = await api.api.friends.messages[":messageId"].$patch({
        param: { messageId: String(messageId) },
        json: { content },
      });
      if (!res.ok) throw new Error("Failed to edit DM");
      return res.json();
    },
    onError: () => toast.error("Failed to edit message"),
  });

  const deleteDmMutation = useMutation({
    mutationFn: async (messageId: number) => {
      const res = await api.api.friends.messages[":messageId"].$delete({
        param: { messageId: String(messageId) },
      });
      if (!res.ok) throw new Error("Failed to delete DM");
      return res.json();
    },
    onError: () => toast.error("Failed to delete message"),
  });

  const members = membersQuery.data ?? [];
  const currentMember = members.find((m) => m.userId === currentUserId);
  const canModerate = currentMember?.role === "owner" || currentMember?.role === "admin";

  const friendsData = friendsQuery.data ?? { friends: [], incoming: [], outgoing: [], blocked: [] };
  const pendingFriendCount = friendsData.incoming.length;
  const dmThreads = dmThreadsQuery.data ?? [];
  const activeDmFriend =
    friendsData.friends.find((f) => f.user.id === activeDmUserId)?.user ??
    dmThreads.find((t) => t.friend.id === activeDmUserId)?.friend ??
    null;

  async function handleSignOut() {
    await signOut();
    void navigate({ to: "/sign-in" });
  }

  return (
    <div className="flex h-screen w-full overflow-hidden bg-background text-foreground">
      <ServerRail
        servers={servers}
        activeServerId={activeServerId}
        pendingFriendCount={pendingFriendCount}
        onSelectHome={() => {
          setIsHomeMode(true);
        }}
        onSelectServer={(id) => {
          setIsHomeMode(false);
          setSelectedServerId(id);
          setSelectedChannelId(null);
        }}
        onCreateServer={async (input) => {
          setIsHomeMode(false);
          await createServerMutation.mutateAsync(input);
        }}
        onJoinServer={async (code) => {
          setIsHomeMode(false);
          await joinServerMutation.mutateAsync(code);
        }}
        isCreating={createServerMutation.isPending}
        isJoining={joinServerMutation.isPending}
      />

      {isHomeMode ? (
        <>
          <DmSidebar
            threads={dmThreads}
            activeFriendId={activeDmUserId}
            pendingFriendCount={pendingFriendCount}
            onSelectFriends={() => setActiveDmUserId(null)}
            onSelectDm={(friendUserId) => setActiveDmUserId(friendUserId)}
            currentUser={session?.user ?? null}
            onSignOut={() => void handleSignOut()}
          />
          {activeDmUserId ? (
            <DmPane
              friend={activeDmFriend}
              messages={dmMessagesQuery.data ?? []}
              currentUserId={currentUserId}
              onSendMessage={async (content) => {
                await sendDmMutation.mutateAsync(content);
              }}
              onEditMessage={async (messageId, content) => {
                await editDmMutation.mutateAsync({ messageId, content });
              }}
              onDeleteMessage={async (messageId) => {
                await deleteDmMutation.mutateAsync(messageId);
              }}
              isLoading={dmMessagesQuery.isLoading}
              isSending={sendDmMutation.isPending}
            />
          ) : (
            <FriendsView
              friends={friendsData.friends}
              incoming={friendsData.incoming}
              outgoing={friendsData.outgoing}
              blocked={friendsData.blocked}
              onSendRequest={async (identifier) => {
                await sendFriendRequestMutation.mutateAsync(identifier);
              }}
              onAcceptRequest={async (friendshipId) => {
                const res = await api.api.friends.requests[":friendshipId"].accept.$post({
                  param: { friendshipId: String(friendshipId) },
                });
                if (!res.ok) toast.error("Failed to accept request");
                else {
                  void queryClient.invalidateQueries({ queryKey: ["friends"] });
                  toast.success("Friend request accepted");
                }
              }}
              onDeclineRequest={async (friendshipId) => {
                const res = await api.api.friends.requests[":friendshipId"].decline.$post({
                  param: { friendshipId: String(friendshipId) },
                });
                if (!res.ok) toast.error("Failed to decline request");
                else void queryClient.invalidateQueries({ queryKey: ["friends"] });
              }}
              onCancelRequest={async (friendshipId) => {
                const res = await api.api.friends[":friendshipId"].$delete({
                  param: { friendshipId: String(friendshipId) },
                });
                if (!res.ok) toast.error("Failed to cancel request");
                else void queryClient.invalidateQueries({ queryKey: ["friends"] });
              }}
              onRemoveFriend={async (friendshipId) => {
                const res = await api.api.friends[":friendshipId"].$delete({
                  param: { friendshipId: String(friendshipId) },
                });
                if (!res.ok) toast.error("Failed to remove friend");
                else void queryClient.invalidateQueries({ queryKey: ["friends"] });
              }}
              onBlockUser={async (userId) => {
                const res = await api.api.friends.block.$post({ json: { userId } });
                if (!res.ok) toast.error("Failed to block user");
                else void queryClient.invalidateQueries({ queryKey: ["friends"] });
              }}
              onUnblockUser={async (userId) => {
                const res = await api.api.friends.block[":userId"].$delete({
                  param: { userId },
                });
                if (!res.ok) toast.error("Failed to unblock user");
                else void queryClient.invalidateQueries({ queryKey: ["friends"] });
              }}
              onOpenDm={(friendUserId) => setActiveDmUserId(friendUserId)}
              isSendingRequest={sendFriendRequestMutation.isPending}
            />
          )}
        </>
      ) : (
        <>
          <ChannelSidebar
            server={activeServer}
            channels={channels}
            activeChannelId={activeChannelId}
            onSelectChannel={setSelectedChannelId}
            onCreateChannel={async (input) => {
              await createChannelMutation.mutateAsync(input);
            }}
            onOpenSettings={activeServer ? () => setShowServerSettings(true) : undefined}
            isCreatingChannel={createChannelMutation.isPending}
            currentUser={session?.user ?? null}
            onSignOut={() => void handleSignOut()}
          />

          <ChatPane
            channel={activeChannel}
            messages={messagesQuery.data ?? []}
            currentUserId={currentUserId}
            canModerate={canModerate}
            showMemberList={showMemberList}
            onToggleMemberList={() => setShowMemberList((prev) => !prev)}
            onSendMessage={async (content) => {
              await sendMessageMutation.mutateAsync(content);
            }}
            onEditMessage={async (messageId, content) => {
              await editMessageMutation.mutateAsync({ messageId, content });
            }}
            onDeleteMessage={async (messageId) => {
              await deleteMessageMutation.mutateAsync(messageId);
            }}
            isLoading={messagesQuery.isLoading}
            isSending={sendMessageMutation.isPending}
          />

          {showMemberList && activeServer && <MemberList members={members} />}
        </>
      )}

      {showServerSettings && activeServer && (
        <ServerSettingsModal
          server={activeServer}
          channels={channels}
          members={members}
          currentUserId={currentUserId}
          onClose={() => setShowServerSettings(false)}
          onUpdateServer={async (input) => {
            const res = await api.api.chat.servers[":serverId"].$patch({
              param: { serverId: String(activeServer.id) },
              json: input,
            });
            if (!res.ok) toast.error("Failed to update server");
            else {
              void queryClient.invalidateQueries({ queryKey: ["chat", "servers"] });
              toast.success("Server updated");
            }
          }}
          onRegenerateInvite={async () => {
            const res = await api.api.chat.servers[":serverId"].invite.$post({
              param: { serverId: String(activeServer.id) },
            });
            if (!res.ok) toast.error("Failed to regenerate invite code");
            else {
              void queryClient.invalidateQueries({ queryKey: ["chat", "servers"] });
              toast.success("Invite code regenerated");
            }
          }}
          onLeaveServer={async () => {
            const res = await api.api.chat.servers[":serverId"].leave.$post({
              param: { serverId: String(activeServer.id) },
            });
            if (!res.ok) toast.error("Failed to leave server");
            else {
              setShowServerSettings(false);
              setSelectedServerId(null);
              void queryClient.invalidateQueries({ queryKey: ["chat", "servers"] });
              toast.success(`Left ${activeServer.name}`);
            }
          }}
          onDeleteServer={async () => {
            const res = await api.api.chat.servers[":serverId"].$delete({
              param: { serverId: String(activeServer.id) },
            });
            if (!res.ok) toast.error("Failed to delete server");
            else {
              setShowServerSettings(false);
              setSelectedServerId(null);
              void queryClient.invalidateQueries({ queryKey: ["chat", "servers"] });
              toast.success(`Deleted ${activeServer.name}`);
            }
          }}
          onUpdateChannel={async (channelId, input) => {
            const res = await api.api.chat.channels[":channelId"].$patch({
              param: { channelId: String(channelId) },
              json: input,
            });
            if (!res.ok) toast.error("Failed to update channel");
            else {
              void queryClient.invalidateQueries({ queryKey: ["chat", "channels", activeServer.id] });
              toast.success("Channel updated");
            }
          }}
          onDeleteChannel={async (channelId) => {
            const res = await api.api.chat.channels[":channelId"].$delete({
              param: { channelId: String(channelId) },
            });
            if (!res.ok) toast.error("Failed to delete channel");
            else {
              void queryClient.invalidateQueries({ queryKey: ["chat", "channels", activeServer.id] });
              toast.success("Channel deleted");
            }
          }}
          onUpdateMemberRole={async (userId, role) => {
            const res = await api.api.chat.servers[":serverId"].members[":userId"].role.$patch({
              param: { serverId: String(activeServer.id), userId },
              json: { role },
            });
            if (!res.ok) toast.error("Failed to update member role");
            else {
              void queryClient.invalidateQueries({ queryKey: ["chat", "members", activeServer.id] });
              toast.success("Member role updated");
            }
          }}
          onKickMember={async (userId) => {
            const res = await api.api.chat.servers[":serverId"].members[":userId"].$delete({
              param: { serverId: String(activeServer.id), userId },
            });
            if (!res.ok) toast.error("Failed to kick member");
            else {
              void queryClient.invalidateQueries({ queryKey: ["chat", "members", activeServer.id] });
              toast.success("Member kicked");
            }
          }}
          onTransferOwnership={async (newOwnerId) => {
            const res = await api.api.chat.servers[":serverId"]["transfer-ownership"].$post({
              param: { serverId: String(activeServer.id) },
              json: { newOwnerId },
            });
            if (!res.ok) toast.error("Failed to transfer ownership");
            else {
              void queryClient.invalidateQueries({ queryKey: ["chat", "servers"] });
              void queryClient.invalidateQueries({ queryKey: ["chat", "members", activeServer.id] });
              toast.success("Ownership transferred");
            }
          }}
        />
      )}
    </div>
  );
}
