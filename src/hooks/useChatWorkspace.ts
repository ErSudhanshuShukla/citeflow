"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  FREEAI_MODELS,
  type ChatDetail,
  type ChatMessage,
  type ChatSummary,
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

  async function deleteChat(chatId: string) {
    const res = await fetch(`/api/chats/${chatId}`, { method: "DELETE" });
    if (!res.ok) {
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(data.error || "Failed to delete chat.");
    }
    setChats((prev) => prev.filter((c) => c.id !== chatId));
    if (activeChatId === chatId) resetChat();
  }

  async function clearAllChats() {
    const res = await fetch("/api/chats", { method: "DELETE" });
    if (!res.ok) {
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(data.error || "Failed to clear chat history.");
    }
    setChats([]);
    resetChat();
  }

  async function sendMessage(text: string) {
    const trimmed = text.trim();
    if (!trimmed || loading) return;

    setError(null);
    const updatedMessages: ChatMessage[] = [
      ...messages,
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

      if (!res.body) throw new Error("No response stream received.");

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let reply = "";
      let started = false;

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        const chunk = decoder.decode(value, { stream: true });
        if (!chunk) continue;

        reply += chunk;
        if (!started) {
          started = true;
          setMessages((prev) => [...prev, { role: "assistant", content: reply }]);
        } else {
          setMessages((prev) => [
            ...prev.slice(0, -1),
            { role: "assistant", content: reply },
          ]);
        }
      }

      if (!started && !reply) throw new Error("No reply received.");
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
    stopStream,
    resetChat,
    toggleTemporary,
    selectChat,
    renameChat,
    deleteChat,
    clearAllChats,
    sendMessage,
  };
}
