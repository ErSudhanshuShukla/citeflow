// Shown while Auth.js resolves the initial session (matches exact composer dimensions)
export function WorkspaceSkeleton() {
  return (
    <main
      aria-label="Loading workspace"
      className="flex flex-1 flex-col justify-end px-4 pb-[max(0.875rem,env(safe-area-inset-bottom))] md:items-center md:justify-center md:pb-10"
    >
      <div className="flex flex-col items-center justify-end gap-2.5 px-2 pb-10 md:mb-6 md:flex-none md:justify-center md:px-0 md:pb-0">
        <div className="h-8 w-56 max-w-full animate-pulse rounded-xl bg-white/8 md:w-60" />
        <div className="h-4.5 w-44 max-w-full animate-pulse rounded-lg bg-white/5 md:h-4" />
      </div>

      {/* Matches mobile prompt rows sitting directly above the composer */}
      <div className="mb-6 flex flex-col gap-3.5 md:hidden">
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} className="flex items-center gap-3.5 px-1 py-1">
            <div className="size-5 shrink-0 animate-pulse rounded-full bg-white/6" />
            <div className="h-4.5 w-52 animate-pulse rounded-lg bg-white/6" />
          </div>
        ))}
      </div>

      {/* Matches real ChatComposer exact height, radius, and bottom control row */}
      <div className="mx-auto w-full max-w-3xl">
        <div className="flex flex-col gap-1.5 rounded-3xl border border-white/10 bg-[#1f1f1f] px-4 py-2.5">
          <div className="h-7 w-28 animate-pulse rounded-lg bg-white/6" />
          <div className="flex items-center justify-end gap-2">
            <div className="h-9 w-24 animate-pulse rounded-full bg-white/6 md:h-8" />
            <div className="size-9 animate-pulse rounded-full bg-white/10 md:size-8" />
          </div>
        </div>
        <div className="mx-auto mt-2 h-4 w-56 animate-pulse rounded bg-white/5 md:h-3.5 md:w-52" />
      </div>

      <div className="mt-4 hidden gap-2 md:flex">
        <div className="h-9 w-40 animate-pulse rounded-full bg-white/5" />
        <div className="h-9 w-40 animate-pulse rounded-full bg-white/5" />
        <div className="h-9 w-44 animate-pulse rounded-full bg-white/5" />
        <div className="h-9 w-36 animate-pulse rounded-full bg-white/5" />
      </div>
    </main>
  );
}

// Shown while fetching a saved conversation from /api/chats/[id]
export function ConversationSkeleton() {
  return (
    <main
      aria-label="Loading conversation"
      className="flex-1 overflow-y-auto px-4 py-6"
    >
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
        <div className="flex justify-end">
          <div className="h-11 w-48 animate-pulse rounded-3xl bg-white/8 sm:w-64" />
        </div>
        <div className="flex flex-col gap-2.5">
          <div className="h-4 w-full animate-pulse rounded-lg bg-white/6" />
          <div className="h-4 w-11/12 animate-pulse rounded-lg bg-white/6" />
          <div className="h-4 w-3/4 animate-pulse rounded-lg bg-white/5" />
        </div>
        <div className="flex justify-end">
          <div className="h-11 w-40 animate-pulse rounded-3xl bg-white/8 sm:w-52" />
        </div>
        <div className="flex flex-col gap-2.5">
          <div className="h-4 w-full animate-pulse rounded-lg bg-white/6" />
          <div className="h-4 w-5/6 animate-pulse rounded-lg bg-white/5" />
        </div>
      </div>
    </main>
  );
}

// Shown inside the sidebar Recents section while chats are loading
export function SidebarChatsSkeleton() {
  return (
    <div aria-label="Loading chats" className="flex flex-col gap-1 px-0">
      {Array.from({ length: 6 }).map((_, index) => (
        <div
          key={index}
          className="h-10.5 w-full animate-pulse rounded-lg bg-white/6 md:h-9"
        />
      ))}
    </div>
  );
}
