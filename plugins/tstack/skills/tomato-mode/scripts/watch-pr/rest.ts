import {
  GhGitHubReader,
  WatcherQueryError,
  mapRollupNode,
  missing,
  parsePullRequest,
  parseReviewThreadPage,
  run,
  runJson,
} from "./github.ts";
import type * as T from "./types.ts";
import { parsePrNumber } from "./types.ts";

// The parsers in github.ts validate what is built from these responses.
type Json = any;

const get = (path: string): Promise<Json> => runJson(["gh", "api", path]);

async function pages(path: string, key?: string): Promise<Json[]> {
  const items: Json[] = [];
  for (let page = 1; ; page++) {
    const value = await get(
      `${path}${path.includes("?") ? "&" : "?"}per_page=100&page=${page}`
    );
    const batch = key === undefined ? value : value?.[key];
    if (!Array.isArray(batch)) missing(`${path} ${key ?? "list"}`, batch);
    items.push(...batch);
    if (batch.length < 100) return items;
  }
}
const repoPath = ({ owner, repo }: T.Repository): string =>
  `repos/${owner}/${repo}`;
const pullPath = (context: T.PrContext): string =>
  `${repoPath(context)}/pulls/${context.number}`;

// Reads GitHub through `gh api` REST calls. A Claude Code on the web session
// refuses GraphQL, which `gh pr` uses too.
export class RestGitHubReader extends GhGitHubReader {
  override async currentPr(pr: T.PrNumber | null): Promise<T.PrContext> {
    const repository = await this.originRepo();
    if (repository !== null && pr !== null)
      return { ...repository, number: pr };
    const branch = (await run(["git", "branch", "--show-current"])).stdout.trim();
    const open =
      repository === null || branch === ""
        ? []
        : await pages(
            `${repoPath(repository)}/pulls?state=open&head=${encodeURIComponent(`${repository.owner}:${branch}`)}`
          );
    if (repository === null || open.length === 0)
      throw new WatcherQueryError({
        kind: "command-exit",
        retryable: true,
        code: 1,
        detail: "found no open PR for the current branch; pass --owner, --repo, and --pr",
      });
    return { ...repository, number: parsePrNumber(open[0].number) };
  }
  override async pullRequest(context: T.PrContext): Promise<T.PullRequestFacts> {
    const pull = await get(pullPath(context));
    const latest = new Map<unknown, unknown>();
    if (pull.state === "open")
      for (const { user, state } of await pages(`${pullPath(context)}/reviews`))
        if (["APPROVED", "CHANGES_REQUESTED", "DISMISSED"].includes(state))
          latest.set(user?.login, state);
    return parsePullRequest(
      {
        mergeable:
          pull.mergeable === null
            ? "UNKNOWN"
            : pull.mergeable
              ? "MERGEABLE"
              : "CONFLICTING",
        mergeStateStatus: String(pull.mergeable_state).toUpperCase(),
        // REST does not say whether a review is required, so only a request for changes is known.
        reviewDecision: [...latest.values()].includes("CHANGES_REQUESTED")
          ? "CHANGES_REQUESTED"
          : null,
        headRefOid: pull.head?.sha,
        headRefName: pull.head?.ref,
        baseRefName: pull.base?.ref,
        state: pull.merged_at ? "MERGED" : String(pull.state).toUpperCase(),
        mergedAt: pull.merged_at,
        isDraft: pull.draft,
      },
      context
    );
  }
  override async openPullRequests(
    repository: T.Repository
  ): Promise<readonly T.OpenPullRequest[]> {
    const open = await pages(`${repoPath(repository)}/pulls?state=open`);
    return open.map((pull) => ({
      number: parsePrNumber(pull.number),
      isCrossRepository: pull.head.repo?.full_name !== pull.base.repo.full_name,
      headRefName: pull.head.ref,
      baseRefName: pull.base.ref,
    }));
  }
  override async checksFastPath(context: T.PrContext): Promise<T.ChecksFastPath> {
    return { kind: "checks", checks: (await this.headChecks(context)).checks };
  }
  override async checkRollupPage(): Promise<T.RollupPage> {
    return { checks: [], endCursor: null };
  }
  override async reviewThreadPage(
    context: T.PrContext
  ): Promise<T.ReviewThreadPage> {
    const threads = await pages(`${pullPath(context)}/ccr/review_threads`);
    return parseReviewThreadPage({
      data: { repository: { pullRequest: { reviewThreads: {
        pageInfo: { hasNextPage: false, endCursor: null },
        nodes: threads.map((thread) => ({
          id: String(thread.id ?? thread.comments?.[0]?.id),
          isResolved: thread.is_resolved ?? thread.isResolved ?? thread.resolved,
          comments: {
            nodes: (thread.comments ?? []).map((comment: Json) => ({
              author: comment.user ?? comment.author ?? null,
              body: comment.body,
              path: comment.path ?? thread.path ?? null,
              line: comment.line ?? thread.line ?? null,
              createdAt: comment.created_at ?? comment.createdAt,
            })),
          },
        })),
      } } } },
    });
  }
  // Only the head: the older commits add a "was passing" note at two requests each.
  override async commitRollups(
    context: T.PrContext
  ): Promise<readonly T.CommitRollup[]> {
    const { sha, checks } = await this.headChecks(context);
    const has = (...kinds: T.Check["kind"][]) =>
      checks.some((check) => kinds.includes(check.kind));
    const state = has("failed")
      ? "FAILURE"
      : has("pending", "code-review-gate")
        ? "PENDING"
        : checks.length > 0
          ? "SUCCESS"
          : null;
    return [{ oid: sha, state }];
  }
  private async headChecks(
    context: T.PrContext
  ): Promise<{ readonly sha: string; readonly checks: readonly T.Check[] }> {
    const sha = (await get(pullPath(context))).head.sha;
    const commit = `${repoPath(context)}/commits/${sha}`;
    const nodes = [
      ...(await pages(`${commit}/check-runs`, "check_runs")).map((check) => ({
        __typename: "CheckRun",
        name: check.name,
        status: check.status,
        conclusion: check.conclusion,
        detailsUrl: check.details_url,
      })),
      ...(await pages(`${commit}/status`, "statuses")).map((status) => ({
        __typename: "StatusContext",
        context: status.context,
        state: status.state,
        description: status.description,
        targetUrl: status.target_url,
      })),
    ];
    return {
      sha,
      checks: nodes
        .map(mapRollupNode)
        .filter((check): check is T.Check => check !== null),
    };
  }
}
