"use client";

import { useCallback, useEffect, useState } from "react";
import type { DailyUsageSnapshot } from "@/lib/ai/streamClient";
import { apiJson } from "@/lib/core/apiClient";
import type { ChatSummary } from "@/types/chat";

/**
 * Owns MongoDB chat list loading, daily quota snapshot, and chat CRUD
 * (rename, pin, share, revoke, delete, clear all).
 */
export function useChatHistory({
  userId,
  activeChatId,
  onError,
  onActiveChatRemoved,
}: {
  userId?: string;
  activeChatId: string | null;
  onError: (message: string | null) => void;
  onActiveChatRemoved: () => void;
}) {
  const [chats, setChats] = useState<ChatSummary[]>([]);
  const [chatsLoading, setChatsLoading] = useState(false);
  const [chatsLoaded, setChatsLoaded] = useState(false);
  const [dailyUsage, setDailyUsage] = useState<DailyUsageSnapshot | null>(null);

  const fetchChats = useCallback(async () => {
    setChatsLoading(true);
    try {
      const res = await fetch("/api/chats");
      if (!res.ok) return;
      const data = (await res.json()) as { chats?: ChatSummary[] };
      setChats(data.chats ?? []);
    } catch {
      // Keep current list on transient refresh failures
    } finally {
      setChatsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!userId) {
      queueMicrotask(() => {
        setChats([]);
        setChatsLoaded(false);
        setDailyUsage(null);
        onError(null);
      });
      return;
    }
    let cancelled = false;
    fetch("/api/chats")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { chats?: ChatSummary[] } | null) => {
        if (!cancelled && data?.chats) setChats(data.chats);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setChatsLoaded(true);
      });
    fetch("/api/usage")
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          data: {
            unlimited?: boolean;
            remaining?: number;
            limit?: number;
          } | null
        ) => {
          if (cancelled || !data) return;
          if (data.unlimited) {
            setDailyUsage(null);
          } else if (
            typeof data.remaining === "number" &&
            typeof data.limit === "number"
          ) {
            setDailyUsage({ remaining: data.remaining, limit: data.limit });
          }
        }
      )
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [userId, onError]);

  const renameChat = useCallback(
    async (chatId: string, title: string) => {
      try {
        const data = await apiJson<{ chat: ChatSummary }>(
          `/api/chats/${chatId}`,
          { method: "PATCH", body: JSON.stringify({ title }) },
          "Failed to rename chat."
        );
        setChats((prev) => prev.map((c) => (c.id === chatId ? data.chat : c)));
      } catch (err) {
        onError(err instanceof Error ? err.message : "Failed to rename chat.");
      }
    },
    [onError]
  );

  const togglePinChat = useCallback(
    async (chatId: string, isPinned: boolean) => {
      try {
        const data = await apiJson<{ chat: ChatSummary }>(
          `/api/chats/${chatId}`,
          { method: "PATCH", body: JSON.stringify({ isPinned }) },
          "Failed to update pin state."
        );
        setChats((prev) => {
          const updated = prev.map((c) => (c.id === chatId ? data.chat : c));
          return [...updated].sort((a, b) => {
            if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
            return (
              new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
            );
          });
        });
      } catch (err) {
        onError(
          err instanceof Error ? err.message : "Failed to update pin state."
        );
      }
    },
    [onError]
  );

  const shareChat = useCallback(async (chatId: string): Promise<string> => {
    const data = await apiJson<{ shareId?: string; shareUrl?: string }>(
      `/api/chats/${chatId}/share`,
      { method: "POST" },
      "Failed to create share link."
    );
    if (!data.shareUrl || !data.shareId) {
      throw new Error("Failed to create share link.");
    }

    setChats((prev) =>
      prev.map((c) =>
        c.id === chatId ? { ...c, isShared: true, shareId: data.shareId } : c
      )
    );

    return `${window.location.origin}${data.shareUrl}`;
  }, []);

  async function revokeShare(chatId: string) {
    await apiJson(
      `/api/chats/${chatId}/share`,
      { method: "DELETE" },
      "Failed to revoke shared link."
    );
    setChats((prev) =>
      prev.map((c) =>
        c.id === chatId ? { ...c, isShared: false, shareId: null } : c
      )
    );
  }

  async function revokeAllShares() {
    const sharedIds = chats
      .filter((c) => c.isShared && c.shareId)
      .map((c) => c.id);
    const results = await Promise.all(
      sharedIds.map(async (id) => {
        try {
          const res = await fetch(`/api/chats/${id}/share`, {
            method: "DELETE",
          });
          return { id, ok: res.ok };
        } catch {
          return { id, ok: false };
        }
      })
    );
    const revokedSet = new Set(results.filter((r) => r.ok).map((r) => r.id));
    if (revokedSet.size > 0) {
      setChats((prev) =>
        prev.map((c) =>
          revokedSet.has(c.id) ? { ...c, isShared: false, shareId: null } : c
        )
      );
    }
    const failedCount = results.length - revokedSet.size;
    if (failedCount > 0) {
      throw new Error(
        `Failed to revoke ${failedCount} shared link${failedCount === 1 ? "" : "s"}.`
      );
    }
  }

  async function deleteChat(chatId: string) {
    await apiJson(
      `/api/chats/${chatId}`,
      { method: "DELETE" },
      "Failed to delete chat."
    );
    setChats((prev) => prev.filter((c) => c.id !== chatId));
    if (activeChatId === chatId) onActiveChatRemoved();
  }

  async function clearAllChats(includeDocs = false) {
    const url = includeDocs ? "/api/chats?includeDocs=true" : "/api/chats";
    await apiJson(url, { method: "DELETE" }, "Failed to clear user data.");
    setChats([]);
    onActiveChatRemoved();
  }

  return {
    chats,
    chatsLoading: chatsLoading || (Boolean(userId) && !chatsLoaded),
    dailyUsage,
    setDailyUsage,
    fetchChats,
    renameChat,
    togglePinChat,
    shareChat,
    revokeShare,
    revokeAllShares,
    deleteChat,
    clearAllChats,
  };
}
