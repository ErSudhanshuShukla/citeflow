"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
  type SubmitEvent,
} from "react";
import { signOut, useSession } from "next-auth/react";
import { ChatComposer } from "@/components/chat/ChatComposer";
import { ChatHeader } from "@/components/chat/ChatHeader";
import { ChatMessages } from "@/components/chat/ChatMessages";
import { HomeDialogs } from "@/components/modals/HomeDialogs";
import { Sidebar } from "@/components/sidebar/Sidebar";
import { ArrowDownIcon, CheckIcon } from "@/components/ui/icons";
import {
  ConversationSkeleton,
  WorkspaceSkeleton,
} from "@/components/ui/Skeletons";
import {
  EmptyChatScreen,
  OfflineScreen,
  SignedOutScreen,
} from "@/components/chat/WelcomeScreen";
import { useChatWorkspace } from "@/hooks/useChatWorkspace";
import { useToast } from "@/hooks/useToast";
import { apiJson } from "@/lib/core/apiClient";
import {
  GREETING_SUBTITLES,
  getTimeBucket,
  getTimeGreeting,
  pickRandomGreetingIndex,
  pickRandomSubtitle,
  type TimeBucket,
} from "@/lib/core/greetings";
import type { ChatSummary } from "@/types/chat";

function TopLayerToast({ message }: { message: string }) {
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    try {
      // Promote into the browser top layer so toast stays sharp above open native `<dialog>` backdrops
      el.showPopover?.();
    } catch {
      // Fallback: fixed positioning still displays outside modal contexts
    }
    return () => {
      try {
        el.hidePopover?.();
      } catch {
        // Already hidden/unmounted
      }
    };
  }, [message]);

  return (
    <div
      ref={ref}
      popover="manual"
      role="status"
      aria-live="polite"
      className="animate-dialog-in fixed top-5 left-1/2 z-60 m-0 flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full border border-emerald-500/30 bg-[#1f2924] px-4 py-2.5 text-xs font-medium text-emerald-200 shadow-2xl shadow-black/60 sm:text-[13px]"
    >
      <CheckIcon className="size-4 text-emerald-400" />
      <span>{message}</span>
    </div>
  );
}

function subscribeOnline(onStoreChange: () => void) {
  window.addEventListener("online", onStoreChange);
  window.addEventListener("offline", onStoreChange);
  return () => {
    window.removeEventListener("online", onStoreChange);
    window.removeEventListener("offline", onStoreChange);
  };
}

export function HomeWorkspace() {
  const { data: session, status } = useSession();
  const chat = useChatWorkspace(session?.user?.id);

  // Layout & modal state
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState<boolean | null>(
    null
  );
  const [prefsLoaded, setPrefsLoaded] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [sharedLinksOpen, setSharedLinksOpen] = useState(false);
  const [docsOpen, setDocsOpen] = useState(false);
  const [docsResetKey, setDocsResetKey] = useState(0);
  const [memoryOpen, setMemoryOpen] = useState(false);
  const { toast, showToast } = useToast();
  const [pendingDeleteChat, setPendingDeleteChat] =
    useState<ChatSummary | null>(null);
  const [deletingChat, setDeletingChat] = useState(false);
  const [clearAllOpen, setClearAllOpen] = useState(false);
  const [clearingAll, setClearingAll] = useState(false);
  const [deleteAccountOpen, setDeleteAccountOpen] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [showScrollDown, setShowScrollDown] = useState(false);
  const isOffline = useSyncExternalStore(
    subscribeOnline,
    () => !navigator.onLine,
    () => false
  );

  // Greeting state (updated after mount so "/" stays statically prerenderable)
  const [greetingBucket, setGreetingBucket] = useState<TimeBucket>("evening");
  const [greetingIndex, setGreetingIndex] = useState(0);
  const [subtitle, setSubtitle] = useState(GREETING_SUBTITLES[0]);

  const bottomRef = useRef<HTMLDivElement>(null);
  const mainScrollRef = useRef<HTMLElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const { shareChat: apiShareChat, setError: setChatError, resetChat, selectChat } = chat;

  const handleShareChat = useCallback(
    async (targetId: string) => {
      try {
        const url = await apiShareChat(targetId);
        await navigator.clipboard.writeText(url).catch(() => {});
        showToast("Link created successfully & copied to clipboard");
      } catch (err) {
        setChatError(
          err instanceof Error ? err.message : "Failed to create share link."
        );
      }
    },
    [apiShareChat, setChatError, showToast]
  );

  const refreshGreeting = useCallback(() => {
    setGreetingBucket(getTimeBucket());
    setGreetingIndex(pickRandomGreetingIndex());
    setSubtitle(pickRandomSubtitle());
  }, []);

  useEffect(() => {
    const id = requestAnimationFrame(refreshGreeting);
    return () => cancelAnimationFrame(id);
  }, [refreshGreeting]);

  // Load saved UI preferences from MongoDB before revealing the sidebar layout
  useEffect(() => {
    const userId = session?.user?.id;
    if (!userId) return;
    let cancelled = false;
    fetch("/api/user/preferences")
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (data: { preferences?: { desktopSidebarOpen?: boolean } } | null) => {
          if (
            !cancelled &&
            typeof data?.preferences?.desktopSidebarOpen === "boolean"
          ) {
            setDesktopSidebarOpen(data.preferences.desktopSidebarOpen);
          }
        }
      )
      .catch(() => {})
      .finally(() => {
        if (!cancelled) {
          setDesktopSidebarOpen((prev) => prev ?? true);
          setPrefsLoaded(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [session?.user?.id]);

  // Avoid smooth-scroll fighting itself on rapid streamed token updates
  useEffect(() => {
    bottomRef.current?.scrollIntoView({
      behavior: chat.loading ? "auto" : "smooth",
    });
  }, [chat.messages, chat.loading]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [chat.input]);

  // Global Ctrl+K / Cmd+K shortcut for chat search
  useEffect(() => {
    if (!session?.user) return;
    function onKeyDown(e: globalThis.KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [session?.user]);

  const handleNewChat = useCallback(() => {
    resetChat();
    setMobileSidebarOpen(false);
    refreshGreeting();
    textareaRef.current?.focus();
  }, [resetChat, refreshGreeting]);

  const handleSelectChat = useCallback(
    async (chatId: string) => {
      const ok = await selectChat(chatId);
      if (ok) setMobileSidebarOpen(false);
    },
    [selectChat]
  );

  const handleCloseMobile = useCallback(() => setMobileSidebarOpen(false), []);
  const handleOpenSearch = useCallback(() => {
    setSearchOpen(true);
    setMobileSidebarOpen(false);
  }, []);
  const handleOpenSharedLinks = useCallback(() => {
    setSharedLinksOpen(true);
    setMobileSidebarOpen(false);
  }, []);
  const handleOpenDocuments = useCallback(() => {
    setDocsOpen(true);
    setMobileSidebarOpen(false);
  }, []);
  const handleOpenMemory = useCallback(() => {
    setMemoryOpen(true);
    setMobileSidebarOpen(false);
  }, []);
  const handleOpenClearAll = useCallback(() => setClearAllOpen(true), []);
  const handleOpenDeleteAccount = useCallback(
    () => setDeleteAccountOpen(true),
    []
  );
  const handleOpenLogout = useCallback(() => setLogoutOpen(true), []);
  const handleSidebarShareChat = useCallback(
    (target: ChatSummary) => {
      setMobileSidebarOpen(false);
      handleShareChat(target.id);
    },
    [handleShareChat]
  );
  const isSignedIn = Boolean(session?.user);
  const handleToggleDesktop = useCallback(() => {
    setDesktopSidebarOpen((prev) => {
      const next = !(prev ?? true);
      if (isSignedIn) {
        fetch("/api/user/preferences", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ desktopSidebarOpen: next }),
        }).catch(() => {});
      }
      return next;
    });
  }, [isSignedIn]);

  async function handleConfirmDelete() {
    if (!pendingDeleteChat || deletingChat) return;
    setDeletingChat(true);
    try {
      await chat.deleteChat(pendingDeleteChat.id);
    } catch (err) {
      chat.setError(
        err instanceof Error ? err.message : "Failed to delete chat."
      );
    } finally {
      setDeletingChat(false);
      setPendingDeleteChat(null);
    }
  }

  async function handleConfirmClearAll() {
    if (clearingAll) return;
    setClearingAll(true);
    try {
      await chat.clearAllChats(true);
      setDocsResetKey((prev) => prev + 1);
      refreshGreeting();
      showToast("All chats, links, documents, and memories cleared");
    } catch (err) {
      chat.setError(
        err instanceof Error ? err.message : "Failed to clear user data."
      );
    } finally {
      setClearingAll(false);
      setClearAllOpen(false);
    }
  }

  async function handleConfirmDeleteAccount() {
    if (deletingAccount) return;
    setDeletingAccount(true);
    try {
      await apiJson(
        "/api/user/account",
        { method: "DELETE" },
        "Failed to delete account."
      );
      await signOut({ redirectTo: "/" });
    } catch (err) {
      setDeletingAccount(false);
      setDeleteAccountOpen(false);
      chat.setError(
        err instanceof Error ? err.message : "Failed to delete account."
      );
    }
  }

  function handleSubmit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    chat.sendMessage(chat.input);
    textareaRef.current?.focus();
  }

  function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      chat.sendMessage(chat.input);
    }
  }

  const isAuthPending = status === "loading" || session === undefined;
  const isWorkspacePending = isAuthPending || (isSignedIn && !prefsLoaded);
  const isEmpty = chat.messages.length === 0 && !chat.loading && !chat.error;
  const canShare =
    isSignedIn &&
    Boolean(chat.activeChatId) &&
    !chat.temporaryMode &&
    chat.messages.length > 0;

  const composer = (
    <ChatComposer
      input={chat.input}
      model={chat.model}
      loading={chat.loading}
      disabled={!isSignedIn}
      temporaryMode={chat.temporaryMode}
      textareaRef={textareaRef}
      onInputChange={chat.setInput}
      onModelChange={chat.setModel}
      onSubmit={handleSubmit}
      onKeyDown={handleKeyDown}
      onStop={chat.stopStream}
      onOpenDocuments={isSignedIn ? handleOpenDocuments : undefined}
      dailyUsage={isSignedIn ? chat.dailyUsage : null}
    />
  );

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-black text-[#ececec]">
      {(isSignedIn || isWorkspacePending) && (
        <Sidebar
          isSignedIn={isSignedIn}
          authLoading={isWorkspacePending}
          mobileOpen={mobileSidebarOpen}
          desktopOpen={desktopSidebarOpen ?? true}
          ready={
            !isWorkspacePending && (!isSignedIn || desktopSidebarOpen !== null)
          }
          chats={chat.chats}
          chatsLoading={isWorkspacePending || chat.chatsLoading}
          activeChatId={chat.activeChatId}
          onCloseMobile={handleCloseMobile}
          onToggleDesktop={handleToggleDesktop}
          onNewChat={handleNewChat}
          onOpenSearch={handleOpenSearch}
          onSelectChat={handleSelectChat}
          onRenameChat={chat.renameChat}
          onTogglePinChat={chat.togglePinChat}
          onShareChat={handleSidebarShareChat}
          onRequestDeleteChat={setPendingDeleteChat}
          onOpenSharedLinks={handleOpenSharedLinks}
          onOpenDocuments={handleOpenDocuments}
          onOpenMemory={handleOpenMemory}
          onRequestClearAll={handleOpenClearAll}
          onRequestDeleteAccount={handleOpenDeleteAccount}
          onRequestLogout={handleOpenLogout}
        />
      )}

      <div className="flex h-dvh min-w-0 flex-1 flex-col bg-black">
        <ChatHeader
          isSignedIn={isSignedIn}
          canShare={canShare}
          temporaryMode={chat.temporaryMode}
          onOpenMobileSidebar={() => setMobileSidebarOpen(true)}
          onOpenShare={() => {
            if (chat.activeChatId) handleShareChat(chat.activeChatId);
          }}
          onToggleTemporary={() => {
            chat.toggleTemporary();
            textareaRef.current?.focus();
          }}
        />

        {isWorkspacePending ? (
          isOffline ? (
            <OfflineScreen />
          ) : (
            <WorkspaceSkeleton />
          )
        ) : !isSignedIn ? (
          isOffline ? (
            <OfflineScreen />
          ) : (
            <SignedOutScreen />
          )
        ) : chat.loadingChat ? (
          <ConversationSkeleton />
        ) : isEmpty ? (
          <EmptyChatScreen
            heading={
              chat.temporaryMode
                ? "Temporary Chat"
                : getTimeGreeting(
                    greetingBucket,
                    session?.user?.name,
                    greetingIndex
                  )
            }
            subtitle={
              chat.temporaryMode
                ? "This chat won't appear in history or be saved to the database."
                : subtitle
            }
            temporaryMode={chat.temporaryMode}
            composer={composer}
            onSelectPrompt={chat.sendMessage}
          />
        ) : (
          <>
            <main
              ref={mainScrollRef}
              onScroll={(e) => {
                const el = e.currentTarget;
                const distFromBottom =
                  el.scrollHeight - el.scrollTop - el.clientHeight;
                setShowScrollDown(distFromBottom > 160);
              }}
              className="scrollbar-thin relative flex-1 overflow-y-auto px-4 py-4"
            >
              <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
                <ChatMessages
                  messages={chat.messages}
                  animate
                  onEditMessage={chat.loading ? undefined : chat.editAndResend}
                />

                {chat.loading &&
                  chat.messages[chat.messages.length - 1]?.role !==
                    "assistant" && (
                    <div className="animate-fade-in flex items-center gap-2 py-1 text-sm text-[#9b9b9b]">
                      <span className="size-3 animate-pulse rounded-full bg-white" />
                      <span>Thinking...</span>
                    </div>
                  )}

                {chat.error && (
                  <div className="animate-message-in rounded-2xl border border-red-500/30 bg-red-950/30 px-4 py-3 text-sm text-red-200">
                    {chat.error}
                  </div>
                )}

                <div ref={bottomRef} className="h-2" />
              </div>
            </main>

            <footer className="relative shrink-0 bg-black px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2">
              {showScrollDown && (
                <button
                  type="button"
                  onClick={() =>
                    bottomRef.current?.scrollIntoView({ behavior: "smooth" })
                  }
                  aria-label="Scroll to latest message"
                  title="Scroll to bottom"
                  className="animate-fade-in absolute -top-11 left-1/2 z-20 flex size-8 -translate-x-1/2 items-center justify-center rounded-full border border-white/15 bg-[#2a2a2a] text-[#e5e5e5] shadow-lg transition hover:bg-[#363636] active:scale-95"
                >
                  <ArrowDownIcon className="size-4" />
                </button>
              )}

              {(isOffline || chat.dailyUsage?.remaining === 0) && (
                <div className="mx-auto mb-2 max-w-3xl rounded-xl border border-amber-500/30 bg-amber-950/30 px-3.5 py-2 text-center text-xs text-amber-200">
                  {isOffline
                    ? "You're offline — check your internet connection."
                    : "Daily message limit reached — resets tomorrow (UTC)."}
                </div>
              )}

              {composer}
            </footer>
          </>
        )}
      </div>

      <HomeDialogs
        isSignedIn={isSignedIn}
        userEmail={session?.user?.email}
        chats={chat.chats}
        searchOpen={searchOpen}
        sharedLinksOpen={sharedLinksOpen}
        docsOpen={docsOpen}
        docsResetKey={docsResetKey}
        memoryOpen={memoryOpen}
        pendingDeleteChat={pendingDeleteChat}
        deletingChat={deletingChat}
        clearAllOpen={clearAllOpen}
        clearingAll={clearingAll}
        deleteAccountOpen={deleteAccountOpen}
        deletingAccount={deletingAccount}
        logoutOpen={logoutOpen}
        loggingOut={loggingOut}
        onCloseSearch={() => setSearchOpen(false)}
        onCloseSharedLinks={() => setSharedLinksOpen(false)}
        onCloseDocs={() => setDocsOpen(false)}
        onCloseMemory={() => setMemoryOpen(false)}
        onSelectChat={handleSelectChat}
        onNewChat={handleNewChat}
        onRevokeShare={chat.revokeShare}
        onRevokeAllShares={chat.revokeAllShares}
        onCancelDeleteChat={() => setPendingDeleteChat(null)}
        onConfirmDeleteChat={handleConfirmDelete}
        onCancelClearAll={() => setClearAllOpen(false)}
        onConfirmClearAll={handleConfirmClearAll}
        onCancelDeleteAccount={() => setDeleteAccountOpen(false)}
        onConfirmDeleteAccount={handleConfirmDeleteAccount}
        onCancelLogout={() => setLogoutOpen(false)}
        onStartLogout={() => setLoggingOut(true)}
        onToast={showToast}
      />
      {/* Floating toast rendered in the top layer above native `<dialog>` modals */}
      {toast && <TopLayerToast key={toast} message={toast} />}
    </div>
  );
}
