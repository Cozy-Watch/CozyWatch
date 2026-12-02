import { getAddedRemovedPRId } from "../getAddedRemovedPRId";
import { getReviewStatusUpdate } from "../getReviewStatusUpdate";
import { getMentions } from "../getMentions";
import { createSyntheticCacheFixture, SYNTHETIC_REPOSITORY_NAME as repositoryName, SYNTHETIC_USER_ID as userId, SYNTHETIC_USERNAME as username } from "./mocks/syntheticCache.mock";

it("hydrates missing repository and detail baselines without historical alerts", () => {
  const { initialCache, finalCache } = createSyntheticCacheFixture();
  delete initialCache.pullRequestsPerRepo[repositoryName];
  delete initialCache.reviewPerRepoPerPullNumber[repositoryName];
  delete initialCache.mentions[repositoryName];
  expect(getAddedRemovedPRId({ initialCache, finalCache, repositoryName, userId })).toEqual({ added: [], removed: [] });
  expect(getReviewStatusUpdate({ initialCache, finalCache, repositoryName, userId })).toEqual({ newReview: [], reviewChanged: [] });
  expect(getMentions({ initialCache, finalCache, repositoryName, username })).toEqual({ addedMentions: [], removedMentions: [] });
});

it("retains genuine new activity after observing empty endpoint responses", () => {
  const { initialCache, finalCache } = createSyntheticCacheFixture();
  initialCache.pullRequestsPerRepo[repositoryName] = {};
  initialCache.reviewPerRepoPerPullNumber[repositoryName] = { 1: [], 2: [] };
  initialCache.mentions[repositoryName] = { "1_1": [], "2_1": [] };
  expect(getAddedRemovedPRId({ initialCache, finalCache, repositoryName, userId }).added.length).toBeGreaterThan(0);
  expect(getReviewStatusUpdate({ initialCache, finalCache, repositoryName, userId }).newReview.length).toBeGreaterThan(0);
  expect(getMentions({ initialCache, finalCache, repositoryName, username }).addedMentions.length).toBeGreaterThan(0);
});

it("alerts for recent activity on a PR absent from the last successful repository poll", () => {
  const { initialCache, finalCache, comments, reviews } = createSyntheticCacheFixture();
  const cutoff = Date.parse("2026-01-02T00:00:00Z");
  const recent = "2026-01-03T00:00:00Z";
  const old = "2026-01-01T00:00:00Z";
  initialCache.pullListStartedAt = { [repositoryName]: cutoff };
  initialCache.pullRequestsPerRepo[repositoryName] = { "1": [] };
  initialCache.mentions[repositoryName] = {};
  initialCache.reviewPerRepoPerPullNumber[repositoryName] = {};
  finalCache.mentions[repositoryName] = { "1_1": [
    { ...comments.added, pullNumber: "1", updated_at: recent },
    { ...comments.existing, pullNumber: "1", updated_at: old },
  ] };
  finalCache.reviewPerRepoPerPullNumber[repositoryName] = { "1": [
    { ...reviews.newReviewer30, submitted_at: recent },
    { ...reviews.finalReviewer20Latest, submitted_at: old },
  ] };
  const args = { initialCache, finalCache, repositoryName, username, userId };
  expect(getMentions(args).addedMentions.map(({ id }) => id)).toEqual([comments.added.id]);
  expect(getReviewStatusUpdate(args).newReview.map(({ reviewId }) => reviewId)).toEqual([reviews.newReviewer30.id]);
});
