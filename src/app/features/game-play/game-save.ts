import { DestroyRef, DOCUMENT, inject, Injectable, signal } from '@angular/core';
import type { GameSessionSnapshot } from '../game-setup/game-session';

const SAVE_KEY = 'grimoire.partie.v2';
const PREVIOUS_TAB_SAVE_KEY = 'grimoire.partie.v1';

export type StepSnapshot = Record<string, unknown>;

interface SavedHistory {
  game: string;
  session: GameSessionSnapshot;
  steps: StepSnapshot[];
}

export interface SavedGame extends SavedHistory {
  owner: string;
  index: number;
}

@Injectable({ providedIn: 'root' })
export class GameSave {
  private readonly window = inject(DOCUMENT).defaultView;
  private readonly resumableGame = signal(!!this.resumable());
  readonly canResume = this.resumableGame.asReadonly();

  constructor() {
    const refresh = (event: StorageEvent) => {
      if (event.key === SAVE_KEY || event.key === null) {
        this.resumableGame.set(!!this.resumable());
      }
    };
    this.window?.addEventListener('storage', refresh);
    inject(DestroyRef).onDestroy(() => this.window?.removeEventListener('storage', refresh));
  }

  resumable(): SavedGame | null {
    const saved = this.read('localStorage');
    return saved && saved.steps[saved.index]['phase'] !== 'finished' ? saved : null;
  }

  forStep(game: string, index: number): SavedGame | null {
    const tabSave = this.read('sessionStorage');
    if (tabSave?.game === game && this.hasStep(tabSave, index)) return { ...tabSave, index };

    const persistentSave = this.read('localStorage');
    if (persistentSave?.game === game && this.hasStep(persistentSave, index)) {
      return { ...persistentSave, index };
    }

    const previous = this.readHistory('sessionStorage', PREVIOUS_TAB_SAVE_KEY);
    return previous?.game === game && this.hasStep(previous, index)
      ? { ...previous, index, owner: '' }
      : null;
  }

  write(save: SavedGame, claim: boolean): void {
    try {
      const serialized = JSON.stringify(save);
      try {
        this.window?.sessionStorage.setItem(SAVE_KEY, serialized);
      } catch {
        // Le stockage de l’onglet est indépendant de la sauvegarde durable.
      }
      const current = this.read('localStorage');
      if (claim || !current || current.owner === save.owner) {
        this.window?.localStorage.setItem(SAVE_KEY, serialized);
        this.resumableGame.set(save.steps[save.index]['phase'] !== 'finished');
      }
    } catch {
      // La partie reste jouable si le navigateur ne permet pas le stockage.
    }
  }

  private read(storage: 'localStorage' | 'sessionStorage'): SavedGame | null {
    const saved = this.readHistory(storage, SAVE_KEY) as SavedGame | null;
    return saved && typeof saved.owner === 'string' && this.hasStep(saved, saved.index)
      ? saved
      : null;
  }

  private readHistory(
    storage: 'localStorage' | 'sessionStorage',
    key: string,
  ): SavedHistory | null {
    try {
      const raw = this.window?.[storage].getItem(key);
      const saved = raw ? JSON.parse(raw) as SavedHistory : null;
      if (
        typeof saved?.game === 'string' &&
        Array.isArray(saved.steps) &&
        Array.isArray(saved.session?.playerAssignments) &&
        saved.session.playerAssignments.length > 0 &&
        Array.isArray(saved.session.roles) &&
        Array.isArray(saved.session.reserveCards) &&
        Array.isArray(saved.session.compositionNotes)
      ) return saved;
    } catch {
      // Une sauvegarde illisible ne bloque pas l’accueil.
    }
    return null;
  }

  private hasStep(save: SavedHistory, index: number): boolean {
    return Number.isSafeInteger(index) && index >= 0 && typeof save.steps[index]?.['phase'] === 'string';
  }
}
