import type { CacheData } from "./getDefaultData";

export function getNewPullActivityCutoff(cache: CacheData, repository: string, pullNumber: string) {
  const startedAt = cache.pullListStartedAt?.[repository];
  if (startedAt === undefined) return undefined;
  const previous = cache.pullRequestsPerRepo[repository];
  if (!previous || Object.values(previous).some(page => page.some(pull => String(pull.number) === pullNumber))) return undefined;
  return startedAt;
}
