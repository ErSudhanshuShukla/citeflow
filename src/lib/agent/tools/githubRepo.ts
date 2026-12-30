import { traceable } from "langsmith/traceable";
import type { AgentTool, ToolContext, ToolResult } from "@/lib/agent/tools/types";
import { extractGitHubRepo } from "@/lib/agent/helpers/web";

/**
 * GitHub Repo Tool — fetches live metadata (stars, forks, issues, license)
 * for any public GitHub repository URL or `owner/repo` slug.
 */
export const githubRepoTool: AgentTool = {
  name: "github_repo",
  label: "Fetching GitHub repo",
  description:
    "Retrieves live stars, forks, language, license, and description for public GitHub repos.",
  shouldRun: (ctx) => extractGitHubRepo(ctx.query) !== null,
  execute: traceable(
    async (ctx: ToolContext): Promise<ToolResult | null> => {
      const repo = extractGitHubRepo(ctx.query);
      if (!repo) return null;

      const res = await fetch(`https://api.github.com/repos/${repo}`, {
        headers: {
          Accept: "application/vnd.github+json",
          "User-Agent": "CiteFlowBot/1.0",
        },
        signal: AbortSignal.timeout(5000),
      });
      if (!res.ok) return null;

      const data = (await res.json()) as {
        full_name?: string;
        description?: string | null;
        stargazers_count?: number;
        forks_count?: number;
        open_issues_count?: number;
        language?: string | null;
        license?: { spdx_id?: string } | null;
        pushed_at?: string;
        html_url?: string;
      };
      if (!data.full_name) return null;

      const stars = (data.stargazers_count ?? 0).toLocaleString();

      return {
        name: "github_repo",
        label: "Fetched GitHub repo",
        detail: `${data.full_name} · ★ ${stars}`,
        contextBlock: `GitHub repository ${data.full_name} (${data.html_url}):
- Description: ${data.description || "None"}
- Stars: ${stars}
- Forks: ${(data.forks_count ?? 0).toLocaleString()}
- Open issues: ${(data.open_issues_count ?? 0).toLocaleString()}
- Language: ${data.language || "N/A"}
- License: ${data.license?.spdx_id || "N/A"}
- Last pushed: ${data.pushed_at?.slice(0, 10) || "N/A"}`,
      };
    },
    { name: "tool:github_repo", run_type: "tool" }
  ),
};
