# CiteFlow

An Applied AI workspace built with **Next.js (App Router)**, **TypeScript**, and **Tailwind CSS**, using an OpenAI-compatible LLM provider pattern (configured with FreeAI by default).

## Current Features
- Clean chat interface with model switcher (`auto/chat:free`, `auto/coding:free`, `auto/reasoning:free`)
- Server-only API route (`/api/chat`) so API keys are never exposed to the client
- New chat reset, auto-scroll, loading state, and error handling

## Roadmap
- Streaming responses (SSE) + Markdown & code copy button
- MongoDB + Mongoose chat history persistence
- RAG: PDF/notes upload with chunking, vector search, and cited answers
- Structured output / tool calling with Zod validation

## Getting Started
1. Copy `.env.example` to `.env.local` and set your `FREEAI_API_KEY`.
2. Install dependencies and start the dev server:
   ```bash
   npm install
   npm run dev
   ```
3. Open `http://localhost:3000`.
