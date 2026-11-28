export type ChatEventType =
  | "message:created"
  | "message:updated"
  | "message:deleted"
  | "channel:created"
  | "channel:updated"
  | "channel:deleted"
  | "server:updated"
  | "server:deleted"
  | "member:joined"
  | "member:updated"
  | "member:removed"
  | "presence:updated"
  | "dm:created"
  | "dm:updated"
  | "dm:deleted"
  | "friend:request"
  | "friend:updated"
  | "friend:removed";

type SendFn = (event: string, data: unknown) => void | Promise<void>;

interface ConnectedClient {
  clientId: string;
  userId: string;
  serverIds: Set<number>;
  send: SendFn;
}

const clients = new Map<string, ConnectedClient>();

function countUserClients(userId: string): number {
  let count = 0;
  for (const client of clients.values()) {
    if (client.userId === userId) {
      count++;
    }
  }
  return count;
}

/** In-memory SSE pub/sub broker and presence tracker for chat events. */
export const chatBroker = {
  subscribe(userId: string, serverIds: number[], send: SendFn): string {
    const clientId = crypto.randomUUID();
    const wasOffline = countUserClients(userId) === 0;
    const serverSet = new Set(serverIds);

    clients.set(clientId, {
      clientId,
      userId,
      serverIds: serverSet,
      send,
    });

    if (wasOffline) {
      for (const serverId of serverSet) {
        this.publishToServer(serverId, "presence:updated", { userId, online: true });
      }
    }

    return clientId;
  },

  unsubscribe(clientId: string): void {
    const client = clients.get(clientId);
    if (!client) return;

    clients.delete(clientId);

    if (countUserClients(client.userId) === 0) {
      for (const serverId of client.serverIds) {
        this.publishToServer(serverId, "presence:updated", {
          userId: client.userId,
          online: false,
        });
      }
    }
  },

  addServerToUser(userId: string, serverId: number): void {
    for (const client of clients.values()) {
      if (client.userId === userId) {
        client.serverIds.add(serverId);
      }
    }
  },

  removeServerFromUser(userId: string, serverId: number): void {
    for (const client of clients.values()) {
      if (client.userId === userId) {
        client.serverIds.delete(serverId);
      }
    }
  },

  publishToServer(serverId: number, event: ChatEventType, data: unknown): void {
    for (const client of clients.values()) {
      if (client.serverIds.has(serverId)) {
        Promise.resolve(client.send(event, data)).catch(() => {});
      }
    }
  },

  publishToUser(userId: string, event: ChatEventType, data: unknown): void {
    for (const client of clients.values()) {
      if (client.userId === userId) {
        Promise.resolve(client.send(event, data)).catch(() => {});
      }
    }
  },

  getOnlineUserIds(): Set<string> {
    const online = new Set<string>();
    for (const client of clients.values()) {
      online.add(client.userId);
    }
    return online;
  },
};
