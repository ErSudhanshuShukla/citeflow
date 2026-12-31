import Link from "next/link";
import { CiteFlowLogo } from "@/components/ui/CiteFlowLogo";

export default function NotFound() {
  return (
    <main className="animate-fade-in flex min-h-dvh flex-col items-center justify-center bg-[#212121] px-4 text-center text-[#ececec]">
      <CiteFlowLogo className="mb-5 size-12 text-white" />
      <p className="text-sm font-medium tracking-widest text-[#8e8e8e]">404</p>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight text-white sm:text-3xl">
        Page not found
      </h1>
      <p className="mt-2.5 max-w-sm text-sm leading-relaxed text-[#9b9b9b]">
        The page you&apos;re looking for doesn&apos;t exist or may have been
        moved.
      </p>
      <Link
        href="/"
        className="mt-7 rounded-full bg-white px-6 py-2.5 text-sm font-medium text-[#0d0d0d] transition hover:bg-[#e5e5e5] active:scale-[0.98]"
      >
        Back to CiteFlow
      </Link>
    </main>
  );
}
