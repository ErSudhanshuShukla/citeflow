"use client";

import { useCallback, useRef, useState } from "react";
import { signIn, signOut, useSession } from "next-auth/react";
import { LogoutIcon, TrashIcon, UserMinusIcon } from "@/components/icons";
import { useClickOutside, useEscapeKey } from "@/hooks/useDialogBehavior";

interface AuthButtonProps {
  variant?: "header" | "sidebar" | "rail";
  align?: "left" | "right";
  onClearAllChats?: () => void;
  onDeleteAccount?: () => void;
  onLogout?: () => void;
}

export function UserAvatar({
  src,
  name,
  className = "h-8 w-8",
}: {
  src?: string | null;
  name?: string | null;
  className?: string;
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  if (src && failedSrc !== src) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt={name ?? "User"}
        referrerPolicy="no-referrer"
        onError={() => setFailedSrc(src)}
        className={`${className} shrink-0 rounded-full object-cover`}
      />
    );
  }

  return (
    <div
      className={`${className} flex shrink-0 items-center justify-center rounded-full bg-emerald-600 text-xs font-semibold text-white`}
    >
      {(name ?? "U").charAt(0).toUpperCase()}
    </div>
  );
}

export function AuthButton({
  variant = "header",
  align = "left",
  onClearAllChats,
  onDeleteAccount,
  onLogout,
}: AuthButtonProps) {
  const { data: session, status } = useSession();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const closeMenu = useCallback(() => setMenuOpen(false), []);
  useClickOutside(menuOpen, [menuRef], closeMenu);
  useEscapeKey(menuOpen, closeMenu);

  if (status === "loading" || session === undefined) {
    return <div className="size-9 animate-pulse rounded-full bg-white/10" />;
  }

  if (session?.user) {
    // ChatGPT-style upward profile popover used by both expanded sidebar and collapsed icon rail
    if (variant === "sidebar" || variant === "rail") {
      const isRail = variant === "rail";
      return (
        <div className="relative" ref={menuRef}>
          {menuOpen && (
            <div
              role="menu"
              aria-label="Account menu"
              className={`animate-dialog-in absolute bottom-full z-50 mb-2 w-60 overflow-hidden rounded-2xl border border-white/10 bg-[#2f2f2f] p-1.5 shadow-2xl shadow-black/60 ${
                isRail
                  ? align === "right"
                    ? "right-0"
                    : "left-0"
                  : "left-0 right-0 w-auto"
              }`}
            >
              <div className="flex items-center gap-2.5 px-2.5 py-2">
                <UserAvatar
                  src={session.user.image}
                  name={session.user.name}
                  className="h-8 w-8"
                />
                <div className="min-w-0 leading-tight">
                  <p className="truncate text-sm font-medium text-white">
                    {session.user.name}
                  </p>
                  {session.user.email && (
                    <p className="truncate text-xs text-[#9b9b9b]">
                      {session.user.email}
                    </p>
                  )}
                </div>
              </div>

              {(onClearAllChats || onDeleteAccount) && (
                <>
                  <div className="my-1.5 h-px bg-white/8" />

                  {onClearAllChats && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        onClearAllChats();
                      }}
                      className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-sm text-[#d4d4d4] transition hover:bg-red-500/12 hover:text-red-200"
                    >
                      <TrashIcon className="h-4 w-4 text-[#a3a3a3]" />
                      <span>Clear all data</span>
                    </button>
                  )}

                  {onDeleteAccount && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        onDeleteAccount();
                      }}
                      className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-sm text-red-400 transition hover:bg-red-500/15 hover:text-red-200"
                    >
                      <UserMinusIcon className="h-4 w-4" />
                      <span>Delete account</span>
                    </button>
                  )}
                </>
              )}

              <div className="my-1.5 h-px bg-white/8" />

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  if (onLogout) {
                    onLogout();
                  } else {
                    signOut({ redirectTo: "/" });
                  }
                }}
                className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-sm text-[#ececec] transition hover:bg-white/8"
              >
                <LogoutIcon className="h-4 w-4 text-[#b4b4b4]" />
                <span>Log out</span>
              </button>
            </div>
          )}

          {isRail ? (
            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-label="Open account menu"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              className="flex h-10 w-10 items-center justify-center rounded-full transition hover:bg-white/8"
            >
              <UserAvatar
                src={session.user.image}
                name={session.user.name}
                className="h-8 w-8"
              />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              className="flex w-full items-center gap-2.5 rounded-xl px-2 py-2 text-left transition hover:bg-white/8"
            >
              <UserAvatar
                src={session.user.image}
                name={session.user.name}
                className="h-8 w-8"
              />
              <div className="min-w-0 leading-tight">
                <p className="truncate text-sm font-medium text-[#ececec]">
                  {session.user.name}
                </p>
                <p className="text-xs text-[#9b9b9b]">Free</p>
              </div>
            </button>
          )}
        </div>
      );
    }

    return <UserAvatar src={session.user.image} name={session.user.name} />;
  }

  return (
    <button
      type="button"
      onClick={() => signIn("google")}
      className="inline-flex h-9 items-center justify-center rounded-full bg-white px-4 text-sm font-medium text-[#0d0d0d] transition hover:bg-[#e5e5e5] active:scale-95"
    >
      Log in
    </button>
  );
}

export function GoogleIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  );
}
