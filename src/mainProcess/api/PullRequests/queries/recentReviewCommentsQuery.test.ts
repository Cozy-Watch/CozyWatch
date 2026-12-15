import { fetchRecentReviewComments } from "./recentReviewCommentsQuery";
import type { CacheData, ReviewComment } from "../utils/getDefaultData";

jest.mock("p-limit", () => () => (work: () => unknown) => Promise.resolve().then(work));
jest.mock("electron-log", () => ({ __esModule: true, default: { warn: jest.fn() } }));

const comment = (url: string, updatedAt: number) => ({
  body: "@me",
  created_at: new Date(updatedAt - 1000).toISOString(),
  updated_at: new Date(updatedAt).toISOString(),
  html_url: url,
  pull_request_url: "https://api.github.com/repos/org/repo/pulls/1",
  user: { login: "reviewer" },
}) as ReviewComment;

const makeCache = (): CacheData => ({
  schemaVersion: 2,
  etagPerRepo: {},
  pullRequestsPerRepo: {},
  reviewPerRepoPerPullNumber: {},
  actionsPerRepo: {},
  pullRequestAddedOrRemoved: { added: [], removed: [] },
  reviewUpdateList: { newReview: [], reviewChanged: [] },
  CIStatusUpdatePerRepo: {},
  mentions: {},
  reviewCommentsPerRepo: {},
  flatPullRequests: [],
});

const repository = { owner: "org", name: "repo" } as never;

it("fetches comments since the last successful sync and merges them into the recent window", async () => {
  const cache = makeCache();
  const old = comment("https://github.com/org/repo/pull/1#discussion_r1", Date.now() - 10_000);
  cache.reviewCommentsPerRepo["org/repo"] = [old];
  cache.reviewCommentsSyncedAt = { "org/repo": Date.now() - 30_000 };
  const newComment = comment("https://github.com/org/repo/pull/1#discussion_r2", Date.now());
  const paginate = jest.fn().mockResolvedValue([newComment]);

  await fetchRecentReviewComments(
    { pulls: { listReviewCommentsForRepo: "endpoint", } , paginate } as never,
    [repository],
    cache,
  );

  const request = paginate.mock.calls[0][1] as { since: string };
  expect(Date.parse(request.since)).toBeLessThanOrEqual(cache.reviewCommentsSyncedAt!["org/repo"]!);
  expect(Date.parse(request.since)).toBeGreaterThan(cache.reviewCommentsSyncedAt!["org/repo"]! - 2 * 60_000);
  expect(cache.reviewCommentsPerRepo["org/repo"]).toEqual([old, newComment]);
  expect(cache.reviewCommentsSyncedAt!["org/repo"]).toBeGreaterThan(0);
});

it("keeps the previous sync watermark when a repository request fails", async () => {
  const cache = makeCache();
  const watermark = Date.now() - 30_000;
  cache.reviewCommentsSyncedAt = { "org/repo": watermark };
  cache.reviewCommentsPerRepo["org/repo"] = [comment("expired", Date.now() - 25 * 60 * 60_000)];

  await fetchRecentReviewComments(
    { pulls: { listReviewCommentsForRepo: "endpoint" }, paginate: jest.fn().mockRejectedValue(new Error("offline")) } as never,
    [repository],
    cache,
  );

  expect(cache.reviewCommentsSyncedAt!["org/repo"]).toBe(watermark);
  expect(cache.reviewCommentsPerRepo["org/repo"]).toEqual([]);
});
