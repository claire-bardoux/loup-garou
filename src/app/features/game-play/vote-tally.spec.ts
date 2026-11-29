import { describe, expect, it } from 'vitest';
import { tallyCaptainElection, tallyVillageVote } from './vote-tally';

describe('tallyCaptainElection', () => {
  it('désigne la personne qui a obtenu la majorité relative', () => {
    expect(tallyCaptainElection({ Alice: 2, Basile: 3, Chloé: 2 }, 0)).toEqual({
      outcome: 'winner',
      winner: 'Basile',
    });
  });

  it('limite le second tour aux ex æquo et accepte une égalité persistante', () => {
    const votes = { Alice: 2, Basile: 1, Chloé: 2 };
    const leaders = ['Alice', 'Chloé'];

    expect(tallyCaptainElection(votes, 0)).toEqual({ outcome: 'runoff', leaders });
    expect(tallyCaptainElection(votes, 1)).toEqual({ outcome: 'tie', leaders });
  });
});

describe('tallyVillageVote', () => {
  it('désigne la personne en tête à partir des voix déjà pondérées', () => {
    expect(tallyVillageVote({ Alice: 2, Basile: 1 }, true, false)).toEqual({
      outcome: 'winner',
      winner: 'Alice',
    });
  });

  it('donne la priorité au départage par le capitaine et limite le vote à un seul second tour', () => {
    const votes = { Alice: 3, Basile: 0, Chloé: 3 };
    const leaders = ['Alice', 'Chloé'];

    expect(tallyVillageVote(votes, true, false)).toEqual({ outcome: 'captain-tiebreak', leaders });
    expect(tallyVillageVote(votes, false, false)).toEqual({ outcome: 'runoff', leaders });
    expect(tallyVillageVote(votes, false, true)).toEqual({ outcome: 'tie', leaders });
  });
});
