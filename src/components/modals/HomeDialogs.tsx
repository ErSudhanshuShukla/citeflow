"use client";

import { signOut } from "next-auth/react";
import { ConfirmDialog } from "@/components/modals/ConfirmDialog";
import { DocumentsModal } from "@/components/modals/DocumentsModal";
import { MemoryModal } from "@/components/modals/MemoryModal";
import { SearchChatsModal } from "@/components/modals/SearchChatsModal";
import { SharedLinksModal } from "@/components/modals/SharedLinksModal";
import type { ChatSummary } from "@/types/chat";

interface HomeDialogsProps {
  isSignedIn: boolean;
  userEmail?: string | null;
  chats: ChatSummary[];
  searchOpen: boolean;
  sharedLinksOpen: boolean;
  docsOpen: boolean;
  docsResetKey: number;
  memoryOpen: boolean;
  pendingDeleteChat: ChatSummary | null;
  deletingChat: boolean;
  clearAllOpen: boolean;
  clearingAll: boolean;
  deleteAccountOpen: boolean;
  deletingAccount: boolean;
  logoutOpen: boolean;
  loggingOut: boolean;
  onCloseSearch: () => void;
  onCloseSharedLinks: () => void;
  onCloseDocs: () => void;
  onCloseMemory: () => void;
  onSelectChat: (chatId: string) => void;
  onNewChat: () => void;
  onRevokeShare: (chatId: string) => Promise<void>;
  onRevokeAllShares: () => Promise<void>;
  onCancelDeleteChat: () => void;
  onConfirmDeleteChat: () => void;
  onCancelClearAll: () => void;
  onConfirmClearAll: () => void;
  onCancelDeleteAccount: () => void;
  onConfirmDeleteAccount: () => void;
  onCancelLogout: () => void;
  onStartLogout: () => void;
  onToast: (message: string) => void;
}

// Groups all workspace modals & confirmation dialogs so page.tsx stays lean and readable
export function HomeDialogs({
  isSignedIn,
  userEmail,
  chats,
  searchOpen,
  sharedLinksOpen,
  docsOpen,
  docsResetKey,
  memoryOpen,
  pendingDeleteChat,
  deletingChat,
  clearAllOpen,
  clearingAll,
  deleteAccountOpen,
  deletingAccount,
  logoutOpen,
  loggingOut,
  onCloseSearch,
  onCloseSharedLinks,
  onCloseDocs,
  onCloseMemory,
  onSelectChat,
  onNewChat,
  onRevokeShare,
  onRevokeAllShares,
  onCancelDeleteChat,
  onConfirmDeleteChat,
  onCancelClearAll,
  onConfirmClearAll,
  onCancelDeleteAccount,
  onConfirmDeleteAccount,
  onCancelLogout,
  onStartLogout,
  onToast,
}: HomeDialogsProps) {
  return (
    <>
      {isSignedIn && (
        <>
          {searchOpen && (
            <SearchChatsModal
              open
              chats={chats}
              onClose={onCloseSearch}
              onSelectChat={onSelectChat}
              onNewChat={onNewChat}
            />
          )}
          {sharedLinksOpen && (
            <SharedLinksModal
              open
              chats={chats}
              onClose={onCloseSharedLinks}
              onRevokeShare={async (id) => {
                try {
                  await onRevokeShare(id);
                  onToast("Share link revoked");
                } catch (err) {
                  onToast(
                    err instanceof Error
                      ? err.message
                      : "Failed to revoke share link"
                  );
                }
              }}
              onRevokeAll={async () => {
                try {
                  await onRevokeAllShares();
                  onToast("All share links revoked");
                } catch (err) {
                  onToast(
                    err instanceof Error
                      ? err.message
                      : "Failed to revoke share links"
                  );
                }
              }}
            />
          )}
          {docsOpen && (
            <DocumentsModal
              key={docsResetKey}
              open
              onClose={onCloseDocs}
              onToast={onToast}
            />
          )}
          {memoryOpen && (
            <MemoryModal open onClose={onCloseMemory} onToast={onToast} />
          )}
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
        onCancel={onCancelDeleteChat}
        onConfirm={onConfirmDeleteChat}
      />

      <ConfirmDialog
        open={clearAllOpen}
        title="Clear all data?"
        description="This will permanently delete all of your saved chats, shared links, Knowledge documents, and saved memories. This action cannot be undone."
        confirmLabel="Clear all data"
        loadingLabel="Clearing..."
        variant="danger"
        loading={clearingAll}
        onCancel={onCancelClearAll}
        onConfirm={onConfirmClearAll}
      />

      <ConfirmDialog
        open={deleteAccountOpen}
        title="Delete account?"
        description={
          <>
            This will permanently delete{" "}
            <span className="font-medium text-white">
              {userEmail || "your account"}
            </span>
            , including all chats, shared links, and Knowledge documents. This
            action cannot be undone.
          </>
        }
        confirmLabel="Delete account"
        loadingLabel="Deleting..."
        variant="danger"
        loading={deletingAccount}
        onCancel={onCancelDeleteAccount}
        onConfirm={onConfirmDeleteAccount}
      />

      <ConfirmDialog
        open={logoutOpen}
        title="Log out?"
        description={
          <>
            Are you sure you want to log out of{" "}
            <span className="font-medium text-white">
              {userEmail || "CiteFlow"}
            </span>
            ?
          </>
        }
        confirmLabel="Log out"
        loadingLabel="Logging out..."
        loading={loggingOut}
        onCancel={onCancelLogout}
        onConfirm={() => {
          onStartLogout();
          signOut({ redirectTo: "/" });
        }}
      />
    </>
  );
}
