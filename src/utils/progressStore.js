import { circuits } from '../data';
import { challenges, getChallengesForCircuit } from '../data/challenges';

export const PROGRESS_STORAGE_KEY = 'lumen-progress';

const VALID_CIRCUIT_IDS = new Set(circuits.map((c) => c.id));
const VALID_CHALLENGE_IDS = new Set(challenges.map((c) => c.id));

function emptyProgress() {
  return {
    circuitsVisited: [],
    challengesAttempted: [],
    challengesSolved: [],
  };
}

function sanitizeIdArray(raw, validSet) {
  if (!Array.isArray(raw)) return [];
  const unique = new Set();
  for (const item of raw) {
    if (typeof item === 'string' && validSet.has(item)) {
      unique.add(item);
    }
  }
  return Array.from(unique);
}

export function loadProgress() {
  try {
    const raw = localStorage.getItem(PROGRESS_STORAGE_KEY);
    if (!raw) return emptyProgress();
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return emptyProgress();
    }
    return {
      circuitsVisited: sanitizeIdArray(parsed.circuitsVisited, VALID_CIRCUIT_IDS),
      challengesAttempted: sanitizeIdArray(parsed.challengesAttempted, VALID_CHALLENGE_IDS),
      challengesSolved: sanitizeIdArray(parsed.challengesSolved, VALID_CHALLENGE_IDS),
    };
  } catch {
    return emptyProgress();
  }
}

export function saveProgress(progress) {
  try {
    const clean = {
      circuitsVisited: sanitizeIdArray(progress.circuitsVisited, VALID_CIRCUIT_IDS),
      challengesAttempted: sanitizeIdArray(progress.challengesAttempted, VALID_CHALLENGE_IDS),
      challengesSolved: sanitizeIdArray(progress.challengesSolved, VALID_CHALLENGE_IDS),
    };
    localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(clean));
    return clean;
  } catch {
    return progress;
  }
}

export function markCircuitVisited(circuitId) {
  if (!VALID_CIRCUIT_IDS.has(circuitId)) return loadProgress();
  const current = loadProgress();
  if (current.circuitsVisited.includes(circuitId)) return current;
  return saveProgress({
    ...current,
    circuitsVisited: [...current.circuitsVisited, circuitId],
  });
}

export function recordChallengeAttempt(challengeId, solved) {
  if (!VALID_CHALLENGE_IDS.has(challengeId)) return loadProgress();
  const current = loadProgress();
  const attempted = current.challengesAttempted.includes(challengeId)
    ? current.challengesAttempted
    : [...current.challengesAttempted, challengeId];
  const solvedList =
    solved && !current.challengesSolved.includes(challengeId)
      ? [...current.challengesSolved, challengeId]
      : current.challengesSolved;

  return saveProgress({
    ...current,
    challengesAttempted: attempted,
    challengesSolved: solvedList,
  });
}

export function resetProgress() {
  const empty = emptyProgress();
  try {
    localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(empty));
  } catch {
    // Ignore storage quota errors
  }
  return empty;
}

export function getProgressSummary(progress) {
  const totalChallenges = challenges.length;
  const totalCircuits = circuits.length;
  const solvedSet = new Set(progress.challengesSolved || []);

  const circuitsCompleted = circuits
    .filter((c) => {
      const list = getChallengesForCircuit(c.id);
      return list.length > 0 && list.every((ch) => solvedSet.has(ch.id));
    })
    .map((c) => c.id);

  const completionPercentage =
    totalChallenges > 0 ? Math.round((solvedSet.size / totalChallenges) * 100) : 0;

  return {
    circuitsVisitedCount: (progress.circuitsVisited || []).length,
    totalCircuits,
    circuitsCompleted,
    circuitsCompletedCount: circuitsCompleted.length,
    challengesAttemptedCount: (progress.challengesAttempted || []).length,
    challengesSolvedCount: solvedSet.size,
    totalChallenges,
    completionPercentage,
  };
}
