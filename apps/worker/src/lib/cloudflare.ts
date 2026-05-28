/**
 * Cloudflare Pages helper.
 *
 * Connects a freshly created GitHub repo to a Cloudflare Pages project so that
 * pushes trigger `npm run build` and deploy to the edge. If CF credentials are
 * not configured we degrade gracefully and just return the conventional
 * `*.pages.dev` URL the project will resolve to once a build completes.
 */

const API = "https://api.cloudflare.com/client/v4";

export interface CloudflareConfig {
  apiToken?: string;
  accountId?: string;
  /** The Pages project name that the org repos deploy under. */
  pagesProject: string;
}

/** The deterministic preview URL for a Pages project's production branch. */
export function conventionalPagesUrl(project: string): string {
  return `https://${project}.pages.dev`;
}

/**
 * Best-effort: ensure a Pages project exists that is wired to the given repo.
 * Returns the live subdomain. Throws only on hard API failures when creds are
 * present; with no creds it returns the conventional URL so the UI still works
 * in local/dev mode.
 */
export async function connectPagesProject(
  cfg: CloudflareConfig,
  repoFullName: string,
  productionBranch: string,
): Promise<string> {
  if (!cfg.apiToken || !cfg.accountId) {
    return conventionalPagesUrl(cfg.pagesProject);
  }

  const [owner, repo] = repoFullName.split("/");
  const res = await fetch(
    `${API}/accounts/${cfg.accountId}/pages/projects`,
    {
      method: "POST",
      headers: {
        authorization: `Bearer ${cfg.apiToken}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        name: `${repo}`,
        production_branch: productionBranch,
        source: {
          type: "github",
          config: {
            owner,
            repo_name: repo,
            production_branch: productionBranch,
            deployments_enabled: true,
          },
        },
        build_config: {
          build_command: "npm run build",
          destination_dir: "dist",
          root_dir: "",
        },
      }),
    },
  );

  const json = (await res.json()) as {
    success: boolean;
    result?: { subdomain?: string };
    errors?: { message: string }[];
  };

  if (!json.success) {
    const msg = json.errors?.map((e) => e.message).join("; ") ?? "unknown error";
    throw new Error(`Cloudflare Pages error: ${msg}`);
  }

  return json.result?.subdomain
    ? `https://${json.result.subdomain}`
    : `https://${repo}.pages.dev`;
}
