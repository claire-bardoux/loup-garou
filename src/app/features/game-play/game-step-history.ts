import { Location } from '@angular/common';
import { DestroyRef, DOCUMENT, effect, inject, Injectable, signal, WritableSignal } from '@angular/core';
import { ScreenHistory } from '../../shared/screen-history';
import { GameSession, type GameSessionSnapshot } from '../game-setup/game-session';
import { GameSave, type StepSnapshot } from './game-save';

const BROWSER_HISTORY_STEPS_ON_RESUME = 20;

interface GameStep {
  game: string;
  index: number;
  firstBrowserStep?: number;
}

interface TrackedValue {
  read(): unknown;
  restore(value: unknown): void;
}

@Injectable()
export class GameStepHistory {
  private readonly location = inject(Location);
  private readonly screenHistory = inject(ScreenHistory);
  private readonly session = inject(GameSession);
  private readonly saves = inject(GameSave);
  private readonly window = inject(DOCUMENT).defaultView;
  private readonly destroyRef = inject(DestroyRef);
  private readonly values = new Map<string, TrackedValue>();
  private game = Math.random().toString(36);
  private owner = this.game;
  private steps: StepSnapshot[] = [];
  private readonly index = signal(0);
  private firstBrowserStep = 0;

  // Les listes et objets suivis sont remplacés lors des mises à jour des signaux.
  track<T>(name: string, initialValue: T): WritableSignal<T> {
    const state = signal(initialValue);
    this.values.set(name, {
      read: state,
      restore: (value) => state.set(value as T),
    });
    return state;
  }

  start(): boolean {
    const state = this.location.getState();
    const browserStep = this.gameStep(state);
    const resume = !browserStep && (state as { resumeGame?: boolean } | null)?.resumeGame === true;
    const saved = browserStep
      ? this.saves.forStep(browserStep.game, browserStep.index)
      : resume ? this.saves.resumable() : null;
    if ((browserStep || resume) && !saved) return false;
    if (saved) {
      this.session.restore(saved.session);
      this.game = saved.game;
      if (!resume && saved.owner) this.owner = saved.owner;
      this.steps = saved.steps;
      this.index.set(saved.index);
      this.restore(this.steps[saved.index]);
    }
    if (!this.session.playerAssignments().length) return false;

    if (resume) {
      this.restoreBrowserHistory();
    } else {
      this.firstBrowserStep = browserStep?.firstBrowserStep ?? 0;
      this.location.replaceState(this.location.path(true), '', this.entryState());
    }
    const subscription = this.location.subscribe(({ state }) => {
      const step = this.gameStep(state);
      if (step?.game === this.game) this.moveTo(step.index);
    });

    const session = this.session.snapshot();
    const save = () => this.save(session);
    if (!browserStep) this.save(session, true);
    effect(save);
    // Sauvegarde aussi les saisies qui précèdent immédiatement une actualisation.
    this.window?.addEventListener('pagehide', save);
    this.destroyRef.onDestroy(() => {
      subscription.unsubscribe();
      this.window?.removeEventListener('pagehide', save);
    });
    return true;
  }

  advance(action: () => void): void {
    const previous = this.capture();
    action();
    if (![...this.values].some(([name, value]) => !Object.is(previous[name], value.read()))) return;

    // Rejouer depuis une ancienne étape remplace les étapes qui la suivaient.
    const index = this.index();
    this.steps.length = index + 1;
    this.steps[index] = previous;
    this.index.set(index + 1);
    this.location.go(this.location.path(true), '', this.entryState());
  }

  back(): void {
    const index = this.index();
    if (index > this.firstBrowserStep) {
      this.location.back();
    } else if (index > 0) {
      this.moveTo(index - 1);
      this.firstBrowserStep = this.index();
      this.location.replaceState(this.location.path(true), '', this.entryState());
    } else {
      this.screenHistory.back('/role-summary');
    }
  }

  private restoreBrowserHistory(): void {
    const index = this.index();
    // L’interface conserve tout l’historique sans recréer toutes les entrées du navigateur.
    this.firstBrowserStep = Math.max(0, index - BROWSER_HISTORY_STEPS_ON_RESUME);
    const url = this.location.path(true);
    this.location.replaceState(url, '', {
      ...this.entryState(this.firstBrowserStep),
      grimoirePreviousScreen: true,
    });
    for (let step = this.firstBrowserStep + 1; step <= index; step += 1) {
      this.location.go(url, '', this.entryState(step));
    }
  }

  private moveTo(index: number): void {
    const target = this.steps[index];
    if (!target || index === this.index()) return;
    this.steps[this.index()] = this.capture();
    this.index.set(index);
    this.restore(target);
  }

  private capture(): StepSnapshot {
    return Object.fromEntries([...this.values].map(([name, value]) => [name, value.read()]));
  }

  private restore(snapshot: StepSnapshot): void {
    for (const [name, value] of this.values) {
      if (Object.hasOwn(snapshot, name)) value.restore(snapshot[name]);
    }
  }

  private save(session: GameSessionSnapshot, claim = false): void {
    const index = this.index();
    this.steps[index] = this.capture();
    this.saves.write({ game: this.game, owner: this.owner, index, session, steps: this.steps }, claim);
  }

  private gameStep(state: unknown): GameStep | undefined {
    const step = (state as { grimoireGameStep?: GameStep } | null)?.grimoireGameStep;
    if (typeof step?.game === 'string' && Number.isSafeInteger(step.index) && step.index >= 0) {
      return step;
    }
    return undefined;
  }

  private entryState(index = this.index()): object {
    return {
      ...(this.location.getState() as object | null),
      resumeGame: false,
      grimoireGameStep: { game: this.game, index, firstBrowserStep: this.firstBrowserStep },
    };
  }
}
