"use client";

import { memo, useState, type ReactNode } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { CheckIcon, CopyIcon } from "@/components/icons";

function CodeBlock({
  language,
  code,
}: {
  language?: string;
  code: string;
}) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API may fail in insecure contexts
    }
  }

  return (
    <div className="my-3 overflow-hidden rounded-xl border border-white/10 bg-[#0d0d0d]">
      <div className="flex items-center justify-between border-b border-white/8 bg-[#1a1a1a] px-3.5 py-2 text-xs text-[#b4b4b4]">
        <span className="font-mono">{language || "text"}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-xs text-[#d4d4d4] transition hover:bg-white/10 hover:text-white"
        >
          {copied ? (
            <>
              <CheckIcon className="h-3.5 w-3.5 text-emerald-400" />
              <span className="text-emerald-400">Copied</span>
            </>
          ) : (
            <>
              <CopyIcon className="h-3.5 w-3.5" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
      <pre className="scrollbar-thin overflow-x-auto p-3.5 text-[13px] leading-6 text-[#ececec]">
        <code className="font-mono">{code}</code>
      </pre>
    </div>
  );
}

export const MarkdownMessage = memo(function MarkdownMessage({
  content,
  showCopy = true,
}: {
  content: string;
  showCopy?: boolean;
}) {
  const [copiedReply, setCopiedReply] = useState(false);

  async function handleCopyReply() {
    try {
      await navigator.clipboard.writeText(content);
      setCopiedReply(true);
      setTimeout(() => setCopiedReply(false), 1800);
    } catch {
      // Clipboard API may fail in insecure contexts
    }
  }

  return (
    <div className="group/msg markdown-body w-full min-w-0 wrap-break-word text-[15px] leading-7 text-[#ececec]">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          h1: ({ children }) => (
            <h1 className="mb-3 mt-5 text-2xl font-semibold text-white first:mt-0">
              {children}
            </h1>
          ),
          h2: ({ children }) => (
            <h2 className="mb-2.5 mt-4 text-xl font-semibold text-white first:mt-0">
              {children}
            </h2>
          ),
          h3: ({ children }) => (
            <h3 className="mb-2 mt-4 text-lg font-semibold text-white first:mt-0">
              {children}
            </h3>
          ),
          p: ({ children }) => (
            <p className="mb-3 last:mb-0">{children}</p>
          ),
          ul: ({ children }) => (
            <ul className="mb-3 list-disc space-y-1.5 pl-6 last:mb-0">
              {children}
            </ul>
          ),
          ol: ({ children }) => (
            <ol className="mb-3 list-decimal space-y-1.5 pl-6 last:mb-0">
              {children}
            </ol>
          ),
          li: ({ children }) => <li className="leading-7">{children}</li>,
          blockquote: ({ children }) => (
            <blockquote className="my-3 border-l-2 border-white/25 pl-4 text-[#c7c7c7] italic">
              {children}
            </blockquote>
          ),
          hr: () => <hr className="my-4 border-white/10" />,
          a: ({ href, children }) => (
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sky-400 underline decoration-sky-400/40 underline-offset-2 transition hover:text-sky-300"
            >
              {children}
            </a>
          ),
          table: ({ children }) => (
            <div className="scrollbar-thin my-3 overflow-x-auto rounded-xl border border-white/10">
              <table className="w-full border-collapse text-left text-sm">
                {children}
              </table>
            </div>
          ),
          thead: ({ children }) => (
            <thead className="bg-white/6 text-xs uppercase text-[#c7c7c7]">
              {children}
            </thead>
          ),
          th: ({ children }) => (
            <th className="border-b border-white/10 px-3.5 py-2.5 font-semibold">
              {children}
            </th>
          ),
          td: ({ children }) => (
            <td className="border-b border-white/6 px-3.5 py-2.5 last:border-b-0">
              {children}
            </td>
          ),
          pre: ({ children }) => <>{children}</>,
          code: ({ className, children }: { className?: string; children?: ReactNode }) => {
            const match = /language-([\w-]+)/.exec(className || "");
            const raw = String(children ?? "").replace(/\n$/, "");
            const isBlock = Boolean(match) || raw.includes("\n");

            if (isBlock) {
              return <CodeBlock language={match?.[1]} code={raw} />;
            }

            return (
              <code className="rounded-md bg-white/10 px-1.5 py-0.5 font-mono text-[13.5px] text-[#f3f3f3]">
                {children}
              </code>
            );
          },
        }}
      >
        {content}
      </ReactMarkdown>

      {showCopy && content.trim().length > 0 && (
        <div className="mt-1.5 flex items-center gap-1 opacity-100 transition md:opacity-0 md:group-hover/msg:opacity-100">
          <button
            type="button"
            onClick={handleCopyReply}
            title={copiedReply ? "Copied" : "Copy response"}
            aria-label="Copy response"
            className="inline-flex h-7 items-center gap-1 rounded-lg px-2 text-xs text-[#9b9b9b] transition hover:bg-white/8 hover:text-white"
          >
            {copiedReply ? (
              <>
                <CheckIcon className="h-3.5 w-3.5 text-emerald-400" />
                <span className="text-emerald-400">Copied</span>
              </>
            ) : (
              <>
                <CopyIcon className="h-3.5 w-3.5" />
                <span>Copy</span>
              </>
            )}
          </button>
        </div>
      )}
    </div>
  );
});
