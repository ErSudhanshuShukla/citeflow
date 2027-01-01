"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useChatHistory } from "@/hooks/useChatHistory";
import {
  parseUsageHeaders,
  readChatNdjsonStream,
} from "@/lib/ai/streamClient";
import { apiJson } from "@/lib/core/apiClient";
import {
  FREEAI_MODELS,
  type ChatDetail,
  type ChatMessage,
} from "@/types/chat";

// Owns live conversation streaming & active chat selection, composing useChatHistory for CRUD
export function useChatWorkspace(userId?: string) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [model, setModel] = useState(FREEAI_MODELS[0].id);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [temporaryMode, setTemporaryMode] = useState(false);
  const [loadingChat, setLoadingChat] = useState(false);
  const [activeChatId, setActiveChatId] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const selectAbortRef = useRef<AbortController | null>(null);
  const selectReqIdRef = useRef(0);
  const lastStopAtRef = useRef(0);

  const abortStream = useCallback((reason: "stop" | "navigate") => {
    abortRef.current?.abort(reason);
    abortRef.current = null;
    setLoading(false);
  }, []);

  const stopStream = useCallback(() => {
    lastStopAtRef.current = Date.now();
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

  useEffect(() => {
    if (!userId) {
      queueMicrotask(() => {
        setMessages([]);
        setActiveChatId(null);
      });
    }
  }, [userId]);

  const history = useChatHistory({
    userId,
    activeChatId,
    onError: setError,
    onActiveChatRemoved: resetChat,
  });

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

  async function sendMessage(
    text: string,
    baseHistory?: ChatMessage[],
    replaceFromIndex?: number
  ) {
    const trimmed = text.trim();
    if (!trimmed || loading) return;
    // Ignore accidental re-submit triggered in the same tap/click as the Stop button
    if (Date.now() - lastStopAtRef.current < 350) return;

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

      const usageUpdate = parseUsageHeaders(res.headers);
      if (usageUpdate !== undefined) history.setDailyUsage(usageUpdate);

      if (!res.body) throw new Error("No response stream received.");

      let assistantMounted = false;
      const { reply, hadUpdate } = await readChatNdjsonStream(res.body, {
        signal: controller.signal,
        onChatId: (chatId) => {
          if (!temporaryMode && !controller.signal.aborted) {
            setActiveChatId(chatId);
          }
        },
        onUpdate: (state) => {
          if (controller.signal.aborted) return;
          const nextMsg: ChatMessage = {
            role: "assistant",
            content: state.reply,
            steps: state.steps,
            sources: state.sources,
          };
          if (!assistantMounted) {
            assistantMounted = true;
            setMessages((prev) => [...prev, nextMsg]);
          } else {
            setMessages((prev) => [...prev.slice(0, -1), nextMsg]);
          }
        },
      });

      if (controller.signal.aborted) {
        if (controller.signal.reason === "stop") {
          setMessages(prevMessages);
          setActiveChatId(prevActiveChatId);
          setInput(trimmed);
        }
        return;
      }

      if (!hadUpdate && !reply) throw new Error("No reply received.");
      if (!temporaryMode) history.fetchChats();
    } catch (err) {
      if (
        controller.signal.aborted ||
        (err instanceof Error && err.name === "AbortError")
      ) {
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
    chats: history.chats,
    chatsLoading: history.chatsLoading,
    loadingChat,
    activeChatId,
    dailyUsage: history.dailyUsage,
    fetchChats: history.fetchChats,
    stopStream,
    resetChat,
    toggleTemporary,
    selectChat,
    renameChat: history.renameChat,
    togglePinChat: history.togglePinChat,
    shareChat: history.shareChat,
    revokeShare: history.revokeShare,
    revokeAllShares: history.revokeAllShares,
    deleteChat: history.deleteChat,
    clearAllChats: history.clearAllChats,
    sendMessage,
    editAndResend,
  };
}
