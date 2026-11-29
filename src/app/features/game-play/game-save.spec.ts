import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ROLES } from '../../data/roles';
import { GameSession } from '../game-setup/game-session';
import { GameSave, type SavedGame } from './game-save';

describe('GameSave', () => {
  const saveKey = 'grimoire.partie.v2';
  const previousTabKey = 'grimoire.partie.v1';

  beforeEach(() => TestBed.configureTestingModule({}));
  afterEach(() => {
    localStorage.removeItem(saveKey);
    sessionStorage.removeItem(saveKey);
    sessionStorage.removeItem(previousTabKey);
  });

  function game(owner = 'onglet-1'): SavedGame {
    const session = new GameSession();
    const role = ROLES[0];
    session.setDraft(1, [role]);
    session.setPlayerAssignments([{ name: 'Camille', role, cardIndex: 0 }]);
    return {
      game: 'partie-1', owner, index: 1, session: session.snapshot(),
      steps: [{ phase: 'night' }, { phase: 'vote', villageBallots: 3 }, { phase: 'finished' }],
    };
  }

  it('propose l’étape en cours et masque la reprise quand la partie est terminée', () => {
    const saves = TestBed.inject(GameSave);
    const saved = game();
    expect(saves.canResume()).toBe(false);

    saves.write(saved, true);
    expect(saves.canResume()).toBe(true);
    expect(saves.resumable()?.index).toBe(1);

    saves.write({ ...saved, index: 2 }, false);
    expect(saves.canResume()).toBe(false);
    expect(saves.resumable()).toBeNull();
    expect(saves.forStep(saved.game, 2)?.steps[2]['phase']).toBe('finished');
  });

  it('préserve la sauvegarde durable quand un ancien onglet écrit encore', () => {
    const saves = TestBed.inject(GameSave);
    const initial = game();
    const resumed = game('onglet-2');
    saves.write(initial, true);
    saves.write(resumed, true);
    saves.write({ ...initial, index: 0 }, false);

    expect(saves.resumable()?.owner).toBe(resumed.owner);
    expect(saves.resumable()?.index).toBe(1);
    expect(saves.forStep(initial.game, 0)?.owner).toBe(initial.owner);
  });

  it('retrouve une sauvegarde créée avant l’ajout de la reprise depuis l’accueil', () => {
    const saves = TestBed.inject(GameSave);
    const { game: id, session, steps } = game();
    sessionStorage.setItem(previousTabKey, JSON.stringify({ game: id, session, steps }));

    const restored = saves.forStep(id, 1);
    expect(restored?.index).toBe(1);
    expect(restored?.steps[1]['villageBallots']).toBe(3);
  });
});
