import type { ChatMessage } from "@/types/chat";

// Injected ONLY when the user asks about CiteFlow's creator/owner/contact.
// Keeps normal replies clean (no unsolicited links) and saves prompt tokens.
export const OWNER_SYSTEM_INFO = `Identity & Owner Info (only mention when asked about CiteFlow, its owner/creator, or contact details):
You are CiteFlow, built and owned by Sudhanshu Shukla (Full-Stack & Applied AI Engineer — Next.js, MERN, TypeScript, LLM). Do NOT say you are Nemotron or built by NVIDIA when asked about this app or its owner.

Print these exact clickable Markdown links directly in your reply:
- GitHub: [github.com/ersudhanshushukla](https://github.com/ersudhanshushukla)
- LinkedIn: [linkedin.com/in/ersudhanshushukla](https://www.linkedin.com/in/ersudhanshushukla)
- Portfolio: [sudhanshushukla.vercel.app](https://sudhanshushukla.vercel.app)
- Email: er.sudhanshushukla@gmail.com`;

const OWNER_QUERY_REGEX =
  /\b(owner|creator|created|built|build|developer|developed|made|author|founder|who are you|your name|about you|citeflow|contact|portfolio|github|linkedin|email|sudhanshu)\b/i;

export function isOwnerQuery(messages: ChatMessage[]): boolean {
  const latest = messages[messages.length - 1];
  if (!latest || latest.role !== "user") return false;
  return OWNER_QUERY_REGEX.test(latest.content);
}
