"use client";

import { memo, useState } from "react";
import { CheckIcon, ChevronDownIcon } from "@/components/ui/icons";
import type { AgentStep } from "@/types/chat";

interface AgentStepsProps {
  steps: AgentStep[];
}

function formatDuration(ms?: number): string | null {
  if (typeof ms !== "number" || ms <= 0) return null;
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

// Compact ChatGPT-style collapsible process trace shown above assistant messages
export const AgentSteps = memo(function AgentSteps({ steps }: AgentStepsProps) {
  const [expanded, setExpanded] = useState(false);

  // Hide skipped no-op steps in the summary unless the user expands
  const visibleSteps = steps.filter((s) => s.status !== "skipped");
  if (visibleSteps.length === 0) return null;

  const activeStep = visibleSteps.find((s) => s.status === "running");
  const isRunning = Boolean(activeStep);
  const totalMs = visibleSteps.reduce((sum, s) => sum + (s.durationMs ?? 0), 0);
  const totalLabel = formatDuration(totalMs);

  const toolSteps = visibleSteps.filter((s) => s.id.startsWith("tool-"));
  const primaryTool = toolSteps[toolSteps.length - 1];

  const summary = isRunning
    ? `${activeStep!.label}...`
    : primaryTool
      ? `${primaryTool.label}${totalLabel ? ` · ${totalLabel}` : ""}`
      : `Thought${totalLabel ? ` for ${totalLabel}` : ""}`;

  return (
    <div className="mb-2">
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        aria-expanded={expanded}
        className="inline-flex items-center gap-1.5 rounded-full py-1 text-[13px] font-medium text-[#9b9b9b] transition hover:text-[#e5e5e5] md:text-xs"
      >
        {isRunning ? (
          <span className="size-2 animate-pulse rounded-full bg-white/80" />
        ) : (
          <CheckIcon className="size-4 text-emerald-400/90 md:size-3.5" />
        )}
        <span>{summary}</span>
        <ChevronDownIcon
          className={`size-4 transition-transform duration-150 md:size-3.5 ${
            expanded ? "rotate-180" : ""
          }`}
        />
      </button>

      {expanded && (
        <ul className="animate-fade-in mt-1.5 ml-1.5 flex flex-col gap-2 border-l border-white/10 pl-3.5">
          {visibleSteps.map((step) => {
            const stepTime = formatDuration(step.durationMs);
            return (
              <li key={step.id} className="text-[13px] leading-relaxed md:text-xs">
                <div className="flex items-center gap-2">
                  {step.status === "running" ? (
                    <span className="size-1.5 animate-pulse rounded-full bg-white" />
                  ) : step.status === "done" ? (
                    <span className="size-1.5 rounded-full bg-emerald-400" />
                  ) : (
                    <span className="size-1.5 rounded-full bg-red-400" />
                  )}
                  <span className="font-medium text-[#d4d4d4]">
                    {step.label}
                  </span>
                  {stepTime && (
                    <span className="text-[10px] tabular-nums text-[#7a7a7a]">
                      {stepTime}
                    </span>
                  )}
                </div>
                {step.detail && (
                  <p className="ml-3.5 text-[11px] text-[#8e8e8e]">
                    {step.detail}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
});
