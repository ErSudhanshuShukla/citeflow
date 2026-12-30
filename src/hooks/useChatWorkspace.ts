"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  FREEAI_MODELS,
  type AgentStep,
  type ChatDetail,
  type ChatMessage,
  type ChatSummary,
  type SourceCitation,
} from "@/types/chat";

// Owns live conversation streaming, active chat selection, and MongoDB history CRUD
export function useChatWorkspace(userId?: string) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [model, setModel] = useState(FREEAI_MODELS[0].id);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [temporaryMode, setTemporaryMode] = useState(false);

  const [chats, setChats] = useState<ChatSummary[]>([]);
  const [chatsLoading, setChatsLoading] = useState(false);
  const [chatsLoaded, setChatsLoaded] = useState(false);
  const [loadingChat, setLoadingChat] = useState(false);
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [dailyUsage, setDailyUsage] = useState<{
    remaining: number;
    limit: number;
  } | null>(null);

  const abortRef = useRef<AbortController | null>(null);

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
    if (!userId) return;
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
  }, [userId]);

  const stopStream = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setLoading(false);
  }, []);

  const resetChat = useCallback(() => {
    stopStream();
    setActiveChatId(null);
    setTemporaryMode(false);
    setMessages([]);
    setError(null);
    setInput("");
  }, [stopStream]);

  const toggleTemporary = useCallback(() => {
    stopStream();
    setActiveChatId(null);
    setMessages([]);
    setError(null);
    setInput("");
    setTemporaryMode((prev) => !prev);
  }, [stopStream]);

  async function selectChat(chatId: string): Promise<boolean> {
    if (chatId === activeChatId && !loading) return true;
    stopStream();
    setError(null);
    setTemporaryMode(false);
    setLoadingChat(true);

    try {
      const res = await fetch(`/api/chats/${chatId}`);
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error || "Failed to load chat.");
      }
      const data = (await res.json()) as { chat: ChatDetail };
      setActiveChatId(data.chat.id);
      setMessages(data.chat.messages);
      if (data.chat.model) setModel(data.chat.model);
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load chat.");
      return false;
    } finally {
      setLoadingChat(false);
    }
  }

  async function renameChat(chatId: string, title: string) {
    try {
      const res = await fetch(`/api/chats/${chatId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error || "Failed to rename chat.");
      }
      const data = (await res.json()) as { chat: ChatSummary };
      setChats((prev) => prev.map((c) => (c.id === chatId ? data.chat : c)));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to rename chat.");
    }
  }

  async function togglePinChat(chatId: string, isPinned: boolean) {
    try {
      const res = await fetch(`/api/chats/${chatId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isPinned }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error || "Failed to update pin state.");
      }
      const data = (await res.json()) as { chat: ChatSummary };
      setChats((prev) => {
        const updated = prev.map((c) => (c.id === chatId ? data.chat : c));
        // Keep pinned chats at the top, each group sorted newest first
        return [...updated].sort((a, b) => {
          if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
          return (
            new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
          );
        });
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to update pin state."
      );
    }
  }

  async function shareChat(chatId: string): Promise<string> {
    const res = await fetch(`/api/chats/${chatId}/share`, { method: "POST" });
    const data = (await res.json().catch(() => ({}))) as {
      shareId?: string;
      shareUrl?: string;
      error?: string;
    };
    if (!res.ok || !data.shareUrl || !data.shareId) {
      throw new Error(data.error || "Failed to create share link.");
    }

    setChats((prev) =>
      prev.map((c) =>
        c.id === chatId
          ? { ...c, isShared: true, shareId: data.shareId }
          : c
      )
    );

    return `${window.location.origin}${data.shareUrl}`;
  }

  async function revokeShare(chatId: string) {
    const res = await fetch(`/api/chats/${chatId}/share`, { method: "DELETE" });
    if (!res.ok) {
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(data.error || "Failed to revoke shared link.");
    }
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
    await Promise.all(
      sharedIds.map((id) =>
        fetch(`/api/chats/${id}/share`, { method: "DELETE" })
      )
    );
    setChats((prev) =>
      prev.map((c) => ({ ...c, isShared: false, shareId: null }))
    );
  }

  async function deleteChat(chatId: string) {
    const res = await fetch(`/api/chats/${chatId}`, { method: "DELETE" });
    if (!res.ok) {
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(data.error || "Failed to delete chat.");
    }
    setChats((prev) => prev.filter((c) => c.id !== chatId));
    if (activeChatId === chatId) resetChat();
  }

  async function clearAllChats(includeDocs = false) {
    const url = includeDocs ? "/api/chats?includeDocs=true" : "/api/chats";
    const res = await fetch(url, { method: "DELETE" });
    if (!res.ok) {
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(data.error || "Failed to clear user data.");
    }
    setChats([]);
    resetChat();
  }

  async function sendMessage(
    text: string,
    baseHistory?: ChatMessage[]
  ) {
    const trimmed = text.trim();
    if (!trimmed || loading) return;

    setError(null);
    const updatedMessages: ChatMessage[] = [
      ...(baseHistory ?? messages),
      { role: "user", content: trimmed },
    ];
    setMessages(updatedMessages);
    setInput("");
    setLoading(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: updatedMessages,
          model,
          chatId: temporaryMode ? null : activeChatId,
          temporary: temporaryMode,
        }),
        signal: controller.signal,
      });

      if (!res.ok) {
        const isJson = (res.headers.get("content-type") || "").includes(
          "application/json"
        );
        const data = isJson ? ((await res.json()) as { error?: string }) : null;
        throw new Error(data?.error || `Request failed (${res.status}).`);
      }

      const returnedChatId = res.headers.get("X-Chat-Id");
      if (!temporaryMode && returnedChatId && returnedChatId !== activeChatId) {
        setActiveChatId(returnedChatId);
      }

      if (res.headers.get("X-Daily-Unlimited") === "true") {
        setDailyUsage(null);
      } else {
        const remainingHeader = res.headers.get("X-Daily-Remaining");
        const limitHeader = res.headers.get("X-Daily-Limit");
        if (remainingHeader !== null && limitHeader !== null) {
          setDailyUsage({
            remaining: Number(remainingHeader),
            limit: Number(limitHeader),
          });
        }
      }

      if (!res.body) throw new Error("No response stream received.");

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let reply = "";
      let steps: AgentStep[] = [];
      let sources: SourceCitation[] | undefined;
      let assistantMounted = false;

      const upsertAssistant = () => {
        const nextMsg: ChatMessage = {
          role: "assistant",
          content: reply,
          steps: steps.length > 0 ? [...steps] : undefined,
          sources,
        };
        if (!assistantMounted) {
          assistantMounted = true;
          setMessages((prev) => [...prev, nextMsg]);
        } else {
          setMessages((prev) => [...prev.slice(0, -1), nextMsg]);
        }
      };

      const mergeStep = (incoming: AgentStep) => {
        const idx = steps.findIndex((s) => s.id === incoming.id);
        if (idx >= 0) {
          steps = steps.map((s, i) => (i === idx ? incoming : s));
        } else {
          steps = [...steps, incoming];
        }
      };

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";

        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line) continue;

          try {
            const event = JSON.parse(line) as {
              type: "meta" | "step" | "token" | "error";
              chatId?: string;
              sources?: SourceCitation[];
              step?: AgentStep;
              text?: string;
              error?: string;
            };

            if (event.type === "meta") {
              if (event.chatId && !temporaryMode) {
                setActiveChatId(event.chatId);
              }
              if (event.sources && event.sources.length > 0) {
                sources = event.sources;
                upsertAssistant();
              }
            } else if (event.type === "step" && event.step) {
              mergeStep(event.step);
              upsertAssistant();
            } else if (event.type === "token" && event.text) {
              reply += event.text;
              upsertAssistant();
            } else if (event.type === "error" && event.error) {
              throw new Error(event.error);
            }
          } catch (parseErr) {
            if (parseErr instanceof Error && !(parseErr instanceof SyntaxError)) {
              throw parseErr;
            }
          }
        }
      }

      if (!assistantMounted && !reply) throw new Error("No reply received.");
      if (!temporaryMode) fetchChats();
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        if (!temporaryMode) fetchChats();
        return;
      }
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      abortRef.current = null;
      setLoading(false);
    }
  }

  const editAndResend = useCallback(
    async (index: number, nextContent: string) => {
      if (loading) return;
      const trimmed = nextContent.trim();
      if (!trimmed) return;
      const priorMessages = messages.slice(0, index);
      await sendMessage(trimmed, priorMessages);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [loading, messages, model, activeChatId, temporaryMode]
  );

  return {
    messages,
    input,
    setInput,
    model,
    setModel,
    loading,
    error,
    setError,
    temporaryMode,
    chats,
    chatsLoading: chatsLoading || (Boolean(userId) && !chatsLoaded),
    loadingChat,
    activeChatId,
    dailyUsage,
    fetchChats,
    stopStream,
    resetChat,
    toggleTemporary,
    selectChat,
    renameChat,
    togglePinChat,
    shareChat,
    revokeShare,
    revokeAllShares,
    deleteChat,
    clearAllChats,
    sendMessage,
    editAndResend,
  };
}
