import {
  RuleBasedMatchingProvider,
  type MatchingRfqInput,
  type MatchingCandidateInput,
  type RankedCandidate,
} from "./rules";
import { recordMatchEvents, searchUmkmDirectoryRepo } from "./repo";

const matchingProvider = new RuleBasedMatchingProvider();

export async function rankAndLogCandidates(
  rfq: MatchingRfqInput,
  candidates: MatchingCandidateInput[]
): Promise<RankedCandidate[]> {
  const ranked = await matchingProvider.rankCandidates(rfq, candidates);
  await recordMatchEvents(rfq.id, ranked);
  return ranked;
}

export async function searchUmkmDirectory(params: {
  query?: string;
  city?: string;
  minCapacity?: number;
}) {
  return searchUmkmDirectoryRepo(params);
}
