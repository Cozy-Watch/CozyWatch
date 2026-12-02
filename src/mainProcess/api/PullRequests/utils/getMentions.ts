import { CacheData, ExtendedComment } from "./getDefaultData";

import { getNewPullActivityCutoff } from "./getNewPullActivityCutoff";

interface Params {
  repositoryName: string;
  initialCache: CacheData;
  finalCache: CacheData;
  username: string;
}

export const getMentions = ({
  repositoryName,
  finalCache,
  initialCache,
  username,
}: Params) => {
  const intialMentionsList = Object.values(
    initialCache.mentions?.[repositoryName] || {}
  ).flat();

  const finalMentionsList = Object.values(
    finalCache.mentions?.[repositoryName] || {}
  ).flat();

  const initialMentions = intialMentionsList.reduce<ExtendedComment[]>(
    (acc, mention) => {
      if (new RegExp(`@${username}(?![a-zA-Z0-9_-])`, "i").test(mention.body ?? "")) {
        return [...acc, mention];
      }
      return acc;
    },
    [],
  );

  const finalMentions = finalMentionsList.reduce<ExtendedComment[]>(
    (acc, mention) => {
      if (new RegExp(`@${username}(?![a-zA-Z0-9_-])`, "i").test(mention.body ?? "")) {
        return [...acc, mention];
      }
      return acc;
    },
    [],
  );

  // Even a successful empty response retains a page; absent pages mean no baseline.
  const observedPulls = new Set(Object.keys(initialCache.mentions?.[repositoryName] ?? {})
    .map(page => page.split("_")[0]));
  const initialIds = new Set(initialMentions.map((m) => m.id));
  const finalIds = new Set(finalMentions.map((m) => m.id));

  const addedMentions = finalMentions.filter(
    (mention) => {
      if (initialIds.has(mention.id)) return false;
      const number = String(mention.pullNumber);
      if (observedPulls.has(number)) return true;
      const cutoff = getNewPullActivityCutoff(initialCache, repositoryName, number);
      return cutoff !== undefined && Date.parse(mention.updated_at ?? mention.created_at) >= cutoff;
    }
  );

  const removedMentions = initialMentions.filter(
    (mention) => !finalIds.has(mention.id)
  );

  return {
    addedMentions,
    removedMentions,
  };
};
