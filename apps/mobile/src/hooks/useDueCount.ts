import { useAvailableReviewList } from '@kashi-koi/core/data/reviewVisibility';
import { isDue } from '@kashi-koi/core/lyrics/review';
import { useNow } from './useNow';

/** How many review lines are due now. */
export function useDueCount() {
  const reviewList = useAvailableReviewList();
  const now = useNow();
  return reviewList.filter((line) => isDue(line, now)).length;
}
