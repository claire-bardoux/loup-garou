type VoteTotals = Readonly<Record<string, number>>;

type CaptainElectionTally =
  | { outcome: 'winner'; winner: string }
  | { outcome: 'runoff' | 'tie'; leaders: string[] };

type VillageVoteTally =
  | { outcome: 'winner'; winner: string }
  | { outcome: 'captain-tiebreak' | 'runoff' | 'tie'; leaders: string[] };

function findLeaders(votes: VoteTotals): string[] {
  const highest = Math.max(0, ...Object.values(votes));
  return Object.keys(votes).filter((name) => votes[name] === highest);
}

export function tallyCaptainElection(votes: VoteTotals, round: number): CaptainElectionTally {
  const leaders = findLeaders(votes);
  if (leaders.length === 1) return { outcome: 'winner', winner: leaders[0] };
  return { outcome: round === 0 ? 'runoff' : 'tie', leaders };
}

export function tallyVillageVote(
  votes: VoteTotals,
  captainCanBreakTie: boolean,
  isRunoff: boolean,
): VillageVoteTally {
  const leaders = findLeaders(votes);
  if (leaders.length === 1) return { outcome: 'winner', winner: leaders[0] };
  if (captainCanBreakTie) return { outcome: 'captain-tiebreak', leaders };
  return { outcome: isRunoff ? 'tie' : 'runoff', leaders };
}
