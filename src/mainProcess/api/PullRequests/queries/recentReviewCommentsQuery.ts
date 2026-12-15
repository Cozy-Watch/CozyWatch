import type { Octokit } from "@octokit/rest";
import Logger from "electron-log";
import pLimit from "p-limit";
import type { CacheData } from "../utils/getDefaultData";
import type { Repository } from "../../../safeStorage/safeStorage.types";

const DAY_MS = 24 * 60 * 60 * 1000;
const OVERLAP_MS = 60 * 1000;

export const fetchRecentReviewComments = async (
  octokit: Octokit,
  repositories: Repository[],
  cache: CacheData,
) => {
  const now = Date.now();
  const cutoff = now - DAY_MS;
  const limit = pLimit(15);
  const results = await Promise.allSettled(
    repositories.map((repo) => limit(async () => {
      const repository = `${repo.owner}/${repo.name}`;
      const previousSync = cache.reviewCommentsSyncedAt?.[repository];
      const sinceTime = Number.isFinite(previousSync)
        ? Math.max(cutoff, (previousSync as number) - OVERLAP_MS)
        : cutoff;
      const comments = await octokit.paginate(
        octokit.pulls.listReviewCommentsForRepo,
        {
          owner: repo.owner,
          repo: repo.name,
          since: new Date(sinceTime).toISOString(),
          sort: "updated",
          direction: "desc",
          per_page: 100,
        },
      );
      return { repository, comments };
    })),
  );

  const next = { ...cache.reviewCommentsPerRepo };
  const syncedAt = { ...cache.reviewCommentsSyncedAt };
  results.forEach((result, index) => {
    const repository = `${repositories[index].owner}/${repositories[index].name}`;
    const recentPrevious = (next[repository] ?? []).filter(
      (comment) => Date.parse(comment.updated_at) >= cutoff,
    );
    if (result.status === "fulfilled") {
      const byUrl = new Map(recentPrevious.map((comment) => [comment.html_url, comment]));
      for (const comment of result.value.comments) {
        if (Date.parse(comment.updated_at) >= cutoff) byUrl.set(comment.html_url, comment);
      }
      next[repository] = [...byUrl.values()];
      syncedAt[repository] = Date.now();
    } else {
      Logger.warn(`[PullRequests] Could not load review comments for ${repository}`, result.reason);
      next[repository] = recentPrevious;
    }
  });
  cache.reviewCommentsPerRepo = next;
  cache.reviewCommentsSyncedAt = syncedAt;
};
