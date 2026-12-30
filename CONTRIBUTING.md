# Contributing to CiteFlow

Thank you for your interest in contributing to **CiteFlow**! Contributions of all sizes — bug fixes, new tools, documentation, and tests — are welcome.

## Getting Started

1. Fork the repository and clone your fork.
2. Install dependencies:
   ```bash
   npm install
   ```
3. Copy `.env.example` to `.env.local` and fill in your local credentials.
4. Start the development server:
   ```bash
   npm run dev
   ```

## Adding a New Agent Tool

1. Create a single focused file under `src/lib/agent/tools/<toolName>.ts` implementing `AgentTool`.
2. Wrap `execute` with `traceable(...)` for LangSmith observability.
3. Register the tool in `TOOL_REGISTRY` inside `src/lib/agent/tools/index.ts`.
4. Add unit tests for any pure helper logic under `src/lib/__tests__/`.

## Before Opening a Pull Request

Run all checks locally:

```bash
npm test
npm run lint
npx tsc --noEmit --noUnusedLocals --noUnusedParameters
npm run build
```

## Commit Style

Please follow **Conventional Commits**:
- `feat(scope): add new capability`
- `fix(scope): fix a bug`
- `refactor(scope): restructure code without changing behavior`
- `docs: update documentation`
- `test: add or update tests`

## Code of Conduct

All contributors are expected to follow our [Code of Conduct](CODE_OF_CONDUCT.md).
