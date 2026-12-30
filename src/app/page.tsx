"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type SubmitEvent,
  type KeyboardEvent,
} from "react";
import { signOut, useSession } from "next-auth/react";
import { ChatComposer } from "@/components/ChatComposer";
import { ChatHeader } from "@/components/ChatHeader";
import { ChatMessages } from "@/components/ChatMessages";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { DocumentsModal } from "@/components/DocumentsModal";
import { SearchChatsModal } from "@/components/SearchChatsModal";
import { SharedLinksModal } from "@/components/SharedLinksModal";
import { Sidebar } from "@/components/Sidebar";
import { CheckIcon } from "@/components/icons";
import {
  ConversationSkeleton,
  WorkspaceSkeleton,
} from "@/components/Skeletons";
import {
  EmptyChatScreen,
  SignedOutScreen,
} from "@/components/WelcomeScreen";
import { useChatWorkspace } from "@/hooks/useChatWorkspace";
import {
  GREETING_SUBTITLES,
  getTimeBucket,
  getTimeGreeting,
  pickRandomGreetingIndex,
  pickRandomSubtitle,
  type TimeBucket,
} from "@/lib/greetings";
import type { ChatSummary } from "@/types/chat";

export default function HomePage() {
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
  const [toast, setToast] = useState<string | null>(null);
  const [pendingDeleteChat, setPendingDeleteChat] =
    useState<ChatSummary | null>(null);
  const [deletingChat, setDeletingChat] = useState(false);
  const [clearAllOpen, setClearAllOpen] = useState(false);
  const [clearingAll, setClearingAll] = useState(false);
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  // Greeting state (updated after mount so "/" stays statically prerenderable)
  const [greetingBucket, setGreetingBucket] = useState<TimeBucket>("evening");
  const [greetingIndex, setGreetingIndex] = useState(0);
  const [subtitle, setSubtitle] = useState(GREETING_SUBTITLES[0]);

  const bottomRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 2800);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  async function handleShareChat(targetId: string) {
    try {
      const url = await chat.shareChat(targetId);
      await navigator.clipboard.writeText(url).catch(() => {});
      showToast("Link created successfully & copied to clipboard");
    } catch (err) {
      chat.setError(
        err instanceof Error ? err.message : "Failed to create share link."
      );
    }
  }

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

  function handleNewChat() {
    chat.resetChat();
    setMobileSidebarOpen(false);
    refreshGreeting();
    textareaRef.current?.focus();
  }

  async function handleSelectChat(chatId: string) {
    const ok = await chat.selectChat(chatId);
    if (ok) setMobileSidebarOpen(false);
  }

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
      await chat.clearAllChats();
      refreshGreeting();
    } catch (err) {
      chat.setError(
        err instanceof Error ? err.message : "Failed to clear chat history."
      );
    } finally {
      setClearingAll(false);
      setClearAllOpen(false);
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
  const isSignedIn = Boolean(session?.user);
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
      onOpenDocuments={isSignedIn ? () => setDocsOpen(true) : undefined}
      dailyUsage={isSignedIn ? chat.dailyUsage : null}
    />
  );

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-black text-[#ececec] md:bg-[#212121]">
      <Sidebar
        isSignedIn={isSignedIn}
        authLoading={isWorkspacePending}
        mobileOpen={mobileSidebarOpen}
        desktopOpen={desktopSidebarOpen ?? true}
        ready={!isWorkspacePending && (!isSignedIn || desktopSidebarOpen !== null)}
        chats={chat.chats}
        chatsLoading={isWorkspacePending || chat.chatsLoading}
        activeChatId={chat.activeChatId}
        onCloseMobile={() => setMobileSidebarOpen(false)}
        onToggleDesktop={() => {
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
        }}
        onNewChat={handleNewChat}
        onOpenSearch={() => {
          setSearchOpen(true);
          setMobileSidebarOpen(false);
        }}
        onSelectChat={handleSelectChat}
        onRenameChat={chat.renameChat}
        onTogglePinChat={chat.togglePinChat}
        onShareChat={(target) => {
          setMobileSidebarOpen(false);
          handleShareChat(target.id);
        }}
        onRequestDeleteChat={setPendingDeleteChat}
        onOpenSharedLinks={() => {
          setSharedLinksOpen(true);
          setMobileSidebarOpen(false);
        }}
        onOpenDocuments={() => {
          setDocsOpen(true);
          setMobileSidebarOpen(false);
        }}
        onRequestClearAll={() => setClearAllOpen(true)}
        onRequestLogout={() => setLogoutOpen(true)}
      />

      <div className="flex h-dvh min-w-0 flex-1 flex-col bg-black md:bg-[#212121]">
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
          <WorkspaceSkeleton />
        ) : !isSignedIn ? (
          <SignedOutScreen />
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
            <main className="scrollbar-thin flex-1 overflow-y-auto px-4 py-4">
              <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
                <ChatMessages messages={chat.messages} animate />

                {chat.loading &&
                  chat.messages[chat.messages.length - 1]?.role !==
                    "assistant" && (
                    <div className="animate-fade-in flex items-center gap-2 py-1 text-sm text-[#9b9b9b]">
                      <span className="h-3 w-3 animate-pulse rounded-full bg-white" />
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

            <footer className="shrink-0 bg-black px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2 md:bg-[#212121]">
              {composer}
              <p className="mt-2 hidden text-center text-[11px] text-[#8e8e8e] md:block">
                CiteFlow can make mistakes. Check important info.
              </p>
            </footer>
          </>
        )}
      </div>

      {isSignedIn && (
        <>
          <SearchChatsModal
            key={String(searchOpen)}
            open={searchOpen}
            chats={chat.chats}
            onClose={() => setSearchOpen(false)}
            onSelectChat={handleSelectChat}
            onNewChat={handleNewChat}
          />
          <SharedLinksModal
            open={sharedLinksOpen}
            chats={chat.chats}
            onClose={() => setSharedLinksOpen(false)}
            onRevokeShare={async (id) => {
              await chat.revokeShare(id);
              showToast("Share link revoked");
            }}
            onRevokeAll={async () => {
              await chat.revokeAllShares();
              showToast("All share links revoked");
            }}
          />
          <DocumentsModal
            open={docsOpen}
            onClose={() => setDocsOpen(false)}
            onToast={showToast}
          />
        </>
      )}

      <ConfirmDialog
        open={Boolean(pendingDeleteChat)}
        title="Delete chat?"
        description={
          <>
            This will permanently delete{" "}
            <span className="font-medium text-white">
              &ldquo;{pendingDeleteChat?.title}&rdquo;
            </span>
            . This action cannot be undone.
          </>
        }
        confirmLabel="Delete"
        loadingLabel="Deleting..."
        variant="danger"
        loading={deletingChat}
        onCancel={() => setPendingDeleteChat(null)}
        onConfirm={handleConfirmDelete}
      />

      <ConfirmDialog
        open={clearAllOpen}
        title="Clear all chats?"
        description="This will permanently delete all of your saved conversations from the database. This action cannot be undone."
        confirmLabel="Clear all"
        loadingLabel="Clearing..."
        variant="danger"
        loading={clearingAll}
        onCancel={() => setClearAllOpen(false)}
        onConfirm={handleConfirmClearAll}
      />

      <ConfirmDialog
        open={logoutOpen}
        title="Log out?"
        description={
          <>
            Are you sure you want to log out of{" "}
            <span className="font-medium text-white">
              {session?.user?.email || "CiteFlow"}
            </span>
            ?
          </>
        }
        confirmLabel="Log out"
        loadingLabel="Logging out..."
        loading={loggingOut}
        onCancel={() => setLogoutOpen(false)}
        onConfirm={() => {
          setLoggingOut(true);
          signOut({ redirectTo: "/" });
        }}
      />
      {/* Subtle floating toast feedback */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="animate-dialog-in fixed top-5 left-1/2 z-60 flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full border border-emerald-500/30 bg-[#1f2924] px-4 py-2.5 text-xs font-medium text-emerald-200 shadow-2xl shadow-black/60 sm:text-[13px]"
        >
          <CheckIcon className="size-4 text-emerald-400" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
