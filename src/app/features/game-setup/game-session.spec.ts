import { describe, expect, it } from 'vitest';
import { ROLES } from '../../data/roles';
import { GameSession, interleaveRolesByTeam } from './game-session';

describe('GameSession', () => {
  it('sauvegarde une copie du brouillon et réinitialise les attributions', () => {
    const session = new GameSession();
    const roles = [ROLES.find((role) => role.id === 'voyante')!];
    session.setPlayerAssignments([{ name: 'Alice', role: roles[0], cardIndex: 0 }]);
    session.chooseDraft();
    session.setDraft(5, roles, [], 'decouverte', ['note']);
    roles.length = 0;
    expect(session.playerCount()).toBe(5);
    expect(session.roles()).toHaveLength(1);
    expect(session.compositionStyle()).toBe('decouverte');
    expect(session.compositionNotes()).toEqual(['note']);
    expect(session.compositionChosen()).toBe(false);
    expect(session.playerAssignments()).toEqual([]);
  });

  it('choisit le brouillon puis conserve les affectations', () => {
    const session = new GameSession();
    const assignment = { name: 'Alice', role: ROLES[0], cardIndex: 2 };
    session.setDraft(13, [ROLES[0]]);
    session.chooseDraft();
    session.setPlayerAssignments([assignment]);
    expect(session.compositionChosen()).toBe(true);
    expect(session.playerAssignments()).toEqual([assignment]);
  });

  it('conserve le paquet et les attributions quand la distribution reprend', () => {
    const session = new GameSession();
    const villager = ROLES.find((role) => role.id === 'simple-villageois')!;
    const wolf = ROLES.find((role) => role.id === 'loup-garou')!;
    const roles = [villager, villager, villager, villager, wolf];
    session.setDraft(5, roles);
    session.chooseDraft();
    session.startDistribution();
    const orderedRoles = session.roles();
    const assignment = { name: 'Alice', role: orderedRoles[1], cardIndex: 1 };
    session.setPlayerAssignments([assignment]);

    session.startDistribution();

    expect(session.distributionStarted()).toBe(true);
    expect(session.roles()).toBe(orderedRoles);
    expect(session.playerAssignments()).toEqual([assignment]);

    session.setDraft(5, roles);
    expect(session.distributionStarted()).toBe(false);
    expect(session.playerAssignments()).toEqual([]);
    expect(session.roles()).toEqual(roles);
  });

  it('reprend une composition manuelle inchangée et réinitialise une composition modifiée', () => {
    const session = new GameSession();
    const villager = ROLES.find((role) => role.id === 'simple-villageois')!;
    const wolf = ROLES.find((role) => role.id === 'loup-garou')!;
    session.setDraft(5, []);
    session.chooseManualComposition([villager, villager, villager, villager, wolf]);
    session.startDistribution();
    const orderedRoles = session.roles();
    const assignment = { name: 'Alice', role: orderedRoles[1], cardIndex: 1 };
    session.setPlayerAssignments([assignment]);

    session.chooseManualComposition([wolf, villager, villager, villager, villager]);

    expect(session.distributionStarted()).toBe(true);
    expect(session.roles()).toBe(orderedRoles);
    expect(session.playerAssignments()).toEqual([assignment]);

    session.chooseManualComposition([wolf, wolf, villager, villager, villager]);
    expect(session.distributionStarted()).toBe(false);
    expect(session.playerAssignments()).toEqual([]);
  });

  it('mélange les équipes pour éviter les longues séries dans l’ordre de distribution', () => {
    const roles = [
      ...Array(4).fill(ROLES.find((role) => role.id === 'simple-villageois')!),
      ...Array(2).fill(ROLES.find((role) => role.id === 'loup-garou')!),
      ROLES.find((role) => role.id === 'ange')!,
      ROLES.find((role) => role.id === 'chien-loup')!,
    ];

    const result = interleaveRolesByTeam(roles, () => 0.5);

    expect(result).toHaveLength(roles.length);
    expect(result.map((role) => role.id).sort()).toEqual(roles.map((role) => role.id).sort());
    expect(result.every((role, index) => index === 0 || role.team !== result[index - 1].team)).toBe(true);
  });
});
