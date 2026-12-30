"use client";

import { useState } from "react";
import { CheckIcon, ChevronDownIcon } from "@/components/icons";
import type { AgentStep } from "@/types/chat";

interface AgentStepsProps {
  steps: AgentStep[];
}

// Compact ChatGPT-style collapsible process trace shown above assistant messages
export function AgentSteps({ steps }: AgentStepsProps) {
  const [expanded, setExpanded] = useState(false);

  if (steps.length === 0) return null;

  const activeStep = steps.find((s) => s.status === "running");
  const isRunning = Boolean(activeStep);
  const completedCount = steps.filter((s) => s.status === "done").length;

  const summary = isRunning
    ? `${activeStep!.label}...`
    : `${completedCount} step${completedCount === 1 ? "" : "s"}`;

  return (
    <div className="mb-2">
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        aria-expanded={expanded}
        className="inline-flex items-center gap-1.5 rounded-full py-1 text-xs font-medium text-[#9b9b9b] transition hover:text-[#e5e5e5]"
      >
        {isRunning ? (
          <span className="size-2 animate-pulse rounded-full bg-white/80" />
        ) : (
          <CheckIcon className="size-3.5 text-emerald-400/90" />
        )}
        <span>{summary}</span>
        <ChevronDownIcon
          className={`size-3.5 transition-transform duration-150 ${
            expanded ? "rotate-180" : ""
          }`}
        />
      </button>

      {expanded && (
        <ul className="animate-fade-in mt-1.5 ml-1.5 flex flex-col gap-2 border-l border-white/10 pl-3.5">
          {steps.map((step) => (
            <li key={step.id} className="text-xs leading-relaxed">
              <div className="flex items-center gap-2">
                {step.status === "running" ? (
                  <span className="size-1.5 animate-pulse rounded-full bg-white" />
                ) : step.status === "done" ? (
                  <span className="size-1.5 rounded-full bg-emerald-400" />
                ) : step.status === "error" ? (
                  <span className="size-1.5 rounded-full bg-red-400" />
                ) : (
                  <span className="size-1.5 rounded-full bg-white/30" />
                )}
                <span className="font-medium text-[#d4d4d4]">{step.label}</span>
              </div>
              {step.detail && (
                <p className="ml-3.5 text-[11px] text-[#8e8e8e]">
                  {step.detail}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
