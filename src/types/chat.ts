// Shared TypeScript types used across client components and API routes

export type Role = "user" | "assistant" | "system";

export interface ChatMessage {
  role: Role;
  content: string;
}

// Lightweight shape returned for the sidebar list (omits full messages payload)
export interface ChatSummary {
  id: string;
  title: string;
  model: string;
  updatedAt: string;
  isPinned: boolean;
  isShared: boolean;
  shareId?: string | null;
  messageCount?: number;
}

// Full conversation payload returned when opening a saved chat
export interface ChatDetail extends ChatSummary {
  messages: ChatMessage[];
}

export interface ModelOption {
  id: string;
  label: string;
}

// FreeAI auto-routed free models shown in the model selector
export const FREEAI_MODELS: ModelOption[] = [
  { id: "auto/chat:free", label: "Auto Chat (Fast)" },
  { id: "auto/coding:free", label: "Auto Coding" },
  { id: "auto/reasoning:free", label: "Auto Reasoning" },
];
