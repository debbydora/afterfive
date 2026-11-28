/** Central query keys so invalidation stays consistent */
export const qk = {
  me: ["me"] as const,
  profiles: {
    all: ["profiles"] as const,
    feed: (filters?: object) => ["profiles", "feed", filters ?? {}] as const,
    detail: (id: string) => ["profiles", "detail", id] as const,
  },
  likes: {
    all: ["likes"] as const,
    list: (tab: string) => ["likes", tab] as const,
  },
  chats: {
    all: ["chats"] as const,
    list: ["chats", "list"] as const,
    detail: (id: string) => ["chats", "detail", id] as const,
    messages: (id: string) => ["chats", "messages", id] as const,
  },
  matches: ["matches"] as const,
  notifications: ["notifications"] as const,
  calls: { iceServers: ["calls", "ice-servers"] as const },
};
