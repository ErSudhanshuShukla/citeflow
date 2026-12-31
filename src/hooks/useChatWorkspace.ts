"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { apiJson } from "@/lib/core/apiClient";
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
  const selectAbortRef = useRef<AbortController | null>(null);
  const selectReqIdRef = useRef(0);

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
        setMessages([]);
        setActiveChatId(null);
        setDailyUsage(null);
        setError(null);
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
  }, [userId]);

  const abortStream = useCallback((reason: "stop" | "navigate") => {
    abortRef.current?.abort(reason);
    abortRef.current = null;
    setLoading(false);
  }, []);

  const stopStream = useCallback(() => {
    abortStream("stop");
  }, [abortStream]);

  const resetChat = useCallback(() => {
    selectReqIdRef.current += 1;
    selectAbortRef.current?.abort();
    selectAbortRef.current = null;
    setLoadingChat(false);
    abortStream("navigate");
    setActiveChatId(null);
    setTemporaryMode(false);
    setMessages([]);
    setError(null);
    setInput("");
  }, [abortStream]);

  const toggleTemporary = useCallback(() => {
    selectReqIdRef.current += 1;
    selectAbortRef.current?.abort();
    selectAbortRef.current = null;
    setLoadingChat(false);
    abortStream("navigate");
    setActiveChatId(null);
    setMessages([]);
    setError(null);
    setInput("");
    setTemporaryMode((prev) => !prev);
  }, [abortStream]);

  const selectChat = useCallback(
    async (chatId: string): Promise<boolean> => {
      if (chatId === activeChatId && !loading) return true;
      abortStream("navigate");
      selectAbortRef.current?.abort();
      const controller = new AbortController();
      selectAbortRef.current = controller;
      const reqId = ++selectReqIdRef.current;

      setError(null);
      setTemporaryMode(false);
      setLoadingChat(true);

      try {
        const data = await apiJson<{ chat: ChatDetail }>(
          `/api/chats/${chatId}`,
          { signal: controller.signal },
          "Failed to load chat."
        );
        if (reqId !== selectReqIdRef.current) return false;
        setActiveChatId(data.chat.id);
        setMessages(data.chat.messages);
        if (data.chat.model) setModel(data.chat.model);
        return true;
      } catch (err) {
        if (
          controller.signal.aborted ||
          (err instanceof Error && err.name === "AbortError")
        ) {
          return false;
        }
        if (reqId !== selectReqIdRef.current) return false;
        setError(err instanceof Error ? err.message : "Failed to load chat.");
        return false;
      } finally {
        if (reqId === selectReqIdRef.current) {
          selectAbortRef.current = null;
          setLoadingChat(false);
        }
      }
    },
    [activeChatId, loading, abortStream]
  );

  const renameChat = useCallback(async (chatId: string, title: string) => {
    try {
      const data = await apiJson<{ chat: ChatSummary }>(
        `/api/chats/${chatId}`,
        { method: "PATCH", body: JSON.stringify({ title }) },
        "Failed to rename chat."
      );
      setChats((prev) => prev.map((c) => (c.id === chatId ? data.chat : c)));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to rename chat.");
    }
  }, []);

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
    },
    []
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
    if (activeChatId === chatId) resetChat();
  }

  async function clearAllChats(includeDocs = false) {
    const url = includeDocs ? "/api/chats?includeDocs=true" : "/api/chats";
    await apiJson(url, { method: "DELETE" }, "Failed to clear user data.");
    setChats([]);
    resetChat();
  }

  async function sendMessage(
    text: string,
    baseHistory?: ChatMessage[],
    replaceFromIndex?: number
  ) {
    const trimmed = text.trim();
    if (!trimmed || loading) return;

    setError(null);
    const prevMessages = messages;
    const prevActiveChatId = activeChatId;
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
          ...(replaceFromIndex !== undefined ? { replaceFromIndex } : {}),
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
      let stepsSnapshot: AgentStep[] | undefined;
      let sources: SourceCitation[] | undefined;
      let assistantMounted = false;

      const upsertAssistant = () => {
        const nextMsg: ChatMessage = {
          role: "assistant",
          content: reply,
          steps: stepsSnapshot,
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
        // Only allocate a new array when steps actually change so memo(AgentSteps) holds during token streaming
        stepsSnapshot = steps.length > 0 ? steps : undefined;
      };

      const processLine = (rawLine: string) => {
        const line = rawLine.trim();
        if (!line) return;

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
      };

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";

        for (const rawLine of lines) {
          processLine(rawLine);
        }
      }
      buffer += decoder.decode();
      if (buffer.trim()) {
        processLine(buffer);
      }

      if (!assistantMounted && !reply) throw new Error("No reply received.");
      if (!temporaryMode) fetchChats();
    } catch (err) {
      if (controller.signal.aborted || (err instanceof Error && err.name === "AbortError")) {
        // On explicit Stop, restore prior UI state to match server-side turn rollback
        if (controller.signal.reason === "stop") {
          setMessages(prevMessages);
          setActiveChatId(prevActiveChatId);
          setInput(trimmed);
        }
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
      await sendMessage(trimmed, priorMessages, index);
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
