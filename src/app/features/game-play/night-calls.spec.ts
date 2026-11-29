import { describe, expect, it } from 'vitest';
import { ROLES } from '../../data/roles';
import { prepareNightCalls } from './night-calls';

type NightCallState = Parameters<typeof prepareNightCalls>[0];

function role(id: string) {
  return ROLES.find((entry) => entry.id === id)!;
}

function nightState(roleIds: string[], overrides: Partial<NightCallState> = {}): NightCallState {
  return {
    basicWolf: role('loup-garou'),
    assignments: () => roleIds.map((name) => ({ name, role: role(name) })),
    roleFor: role,
    infectedPowerRoles: () => ({}),
    isWolfAligned: (name) => role(name).team === 'loup',
    aliveNames: () => roleIds,
    deadNames: () => [],
    infectedDeathsTonight: () => [],
    nightNumber: () => 1,
    servanteFirstNightRole: () => null,
    comedianNightsPlayed: () => 0,
    reserveCards: () => [],
    comedianRolesUsed: () => [],
    comedianCurrentNightRole: () => null,
    calledIds: () => [],
    foxPowerLost: () => false,
    nightVictim: () => null,
    wolvesPassed: () => false,
    wolfVictims: () => [],
    savedVictim: () => false,
    infectionUsed: () => false,
    witchHealUsed: () => false,
    witchPoisonUsed: () => false,
    ...overrides,
  };
}

describe('prepareNightCalls', () => {
  it('respecte l’ordre d’appel de la première nuit indépendamment de l’ordre des joueurs', () => {
    const state = nightState(['sorciere', 'loup-garou', 'renard', 'cupidon', 'voleur']);

    const calls = prepareNightCalls(state);
    expect(calls.map(({ id }) => id)).toEqual([
      'voleur',
      'cupidon',
      'renard',
      'loups',
      'sorciere',
    ]);
    expect(calls.find(({ id }) => id === 'loups')).toMatchObject({ action: 'wolves', targets: 1 });
  });

  it('appelle les loups spéciaux dès la première nuit après le choix de la victime', () => {
    const roles = ['grand-mechant-loup', 'infect-pere-des-loups', 'chien-loup', 'voyante', 'sorciere'];
    const state = nightState(roles, { nightVictim: () => 'voyante' });
    expect(prepareNightCalls(state).map(({ id }) => id)).toEqual([
      'chien-loup', 'voyante', 'loups', 'infect-pere-des-loups', 'grand-mechant-loup', 'sorciere',
    ]);

    const afterElimination = { ...state, aliveNames: () => roles.filter((id) => id !== 'chien-loup'), deadNames: () => ['chien-loup'] };
    expect(prepareNightCalls(afterElimination).map(({ id }) => id)).not.toContain('grand-mechant-loup');
  });

  it('rappelle en milieu de partie le pouvoir de première nuit récupéré par la Servante', () => {
    const state = nightState(['voleur', 'cupidon'], {
      nightNumber: () => 3,
      servanteFirstNightRole: () => 'cupidon',
    });

    expect(prepareNightCalls(state)).toEqual([
      expect.objectContaining({ id: 'cupidon', targets: 2, firstNightOnly: true }),
    ]);
  });

  it('garde le pouvoir nocturne du joueur infecté et l’inclut dans l’appel des loups', () => {
    const state = nightState(['loup-garou'], {
      infectedPowerRoles: () => ({ 'loup-garou': role('voyante') }),
    });

    expect(prepareNightCalls(state)).toEqual([
      expect.objectContaining({ id: 'voyante', role: role('voyante') }),
      expect.objectContaining({ id: 'loups', role: role('loup-garou') }),
    ]);
    expect(prepareNightCalls({ ...state, infectedDeathsTonight: () => ['loup-garou'] })).toEqual(
      [],
    );
  });

  it('retire aussi le pouvoir d’infection emprunté après son utilisation', () => {
    const state = nightState(['comedien', 'infect-pere-des-loups'], {
      nightNumber: () => 2,
      comedianCurrentNightRole: () => role('infect-pere-des-loups'),
      calledIds: () => ['comedien', 'loups'],
      nightVictim: () => 'Victime',
    });

    expect(prepareNightCalls(state).filter(({ action }) => action === 'infect')).toHaveLength(2);
    expect(
      prepareNightCalls({ ...state, infectionUsed: () => true }).filter(
        ({ action }) => action === 'infect',
      ),
    ).toEqual([]);
  });

  it('attend une victime avant de proposer le pouvoir de la Sorcière emprunté par le Comédien', () => {
    const state = nightState(['comedien', 'loup-garou'], {
      nightNumber: () => 2,
      comedianCurrentNightRole: () => role('sorciere'),
      calledIds: () => ['comedien'],
    });

    expect(prepareNightCalls(state).map(({ id }) => id)).toEqual(['loups']);
    expect(
      prepareNightCalls({ ...state, nightVictim: () => 'comedien' }).map(({ id }) => id),
    ).toEqual(['comedien-pouvoir', 'loups']);
  });

  it.each(['sorciere', 'grand-mechant-loup', 'infect-pere-des-loups'])(
    'rend le pouvoir emprunté de %s disponible dès la première nuit',
    (roleId) => {
      const state = nightState(['comedien', 'loup-garou'], {
        reserveCards: () => [role(roleId)],
        comedianCurrentNightRole: () => role(roleId),
        calledIds: () => ['comedien'],
        nightVictim: () => 'Victime',
      });

      expect(prepareNightCalls(state).map(({ id }) => id))
        .toEqual(['comedien', 'comedien-pouvoir', 'loups']);
    },
  );

  it('garde le pouvoir emprunté du Loup-Garou Blanc pour une nuit paire', () => {
    const state = nightState(['comedien', 'loup-garou'], {
      reserveCards: () => [role('loup-garou-blanc')],
      comedianCurrentNightRole: () => role('loup-garou-blanc'),
      calledIds: () => ['comedien'],
    });
    expect(prepareNightCalls(state).map(({ id }) => id)).toEqual(['loups']);
    expect(prepareNightCalls({ ...state, nightNumber: () => 2 }).map(({ id }) => id))
      .toEqual(['comedien', 'comedien-pouvoir', 'loups']);
  });
});
