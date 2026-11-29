import type { Signal, WritableSignal } from '@angular/core';
import type { Role } from '../../models /role.model';

type DeathCause = 'night' | 'vote' | 'power';
type DeathDestination = 'morning' | 'result';
type EliminationPhase =
  | DeathDestination
  | 'servante-choice'
  | 'captain-successor'
  | 'hunter-shot'
  | 'finished';

interface EliminationState {
  roleFor(name: string): Role;
  readonly assignments: Signal<readonly { name: string; cardIndex: number }[]>;
  readonly nightNumber: Signal<number>;
  readonly nightVictim: Signal<string | null>;
  readonly lovers: Signal<readonly string[]>;
  readonly mentorByName: Signal<Readonly<Record<string, string>>>;
  readonly sectarianGroup: Signal<'A' | 'B' | null>;
  readonly villageGroups: Signal<Readonly<Record<string, 'A' | 'B'>>>;

  readonly aliveNames: WritableSignal<string[]>;
  readonly deadNames: WritableSignal<string[]>;
  readonly deathQueue: WritableSignal<string[]>;
  readonly deathQueueCause: WritableSignal<DeathCause>;
  readonly eliminatedPlayerName: WritableSignal<string | null>;
  readonly captain: WritableSignal<string | null>;
  readonly successionReturnsToMorning: WritableSignal<boolean>;
  readonly successionMessage: WritableSignal<string>;
  readonly hunterEligibleDeaths: WritableSignal<string[]>;
  readonly hunterUsed: WritableSignal<string[]>;
  readonly pendingHunter: WritableSignal<string | null>;
  readonly pendingServante: WritableSignal<string | null>;
  readonly servanteDeclinedVictim: WritableSignal<string | null>;
  readonly roleOverrides: WritableSignal<Record<string, Role>>;
  readonly infectedNames: WritableSignal<string[]>;
  readonly firstVillageVoteDone: WritableSignal<boolean>;
  readonly secondVoteInProgress: WritableSignal<boolean>;
  readonly resultMessage: WritableSignal<string>;
  readonly winnerMessage: WritableSignal<string>;
}

interface EliminationRules {
  readonly basicWolf: Role;
  readonly simpleVillager: Role;
  isWolfAligned(name: string): boolean;
  resetTakenRolePower(roleId: string, holder: string): void;
  prepareMorning(): boolean;
  setPhase(phase: EliminationPhase): void;
}

export class Eliminations {
  constructor(
    private readonly state: EliminationState,
    private readonly rules: EliminationRules,
  ) {}

  // Nuit et votes — traitement des éliminations et de leurs effets en chaîne
  resolveDeaths(names: string[], cause: DeathCause, destination: DeathDestination): void {
    const { state } = this;
    state.deathQueueCause.set(cause);
    const hunterDeaths = cause === 'night' || cause === 'vote' ? [...names] : [];
    if (hunterDeaths.length && state.lovers().some((name) => hunterDeaths.includes(name)))
      hunterDeaths.push(...state.lovers());
    state.hunterEligibleDeaths.set([
      ...new Set([...state.hunterEligibleDeaths(), ...hunterDeaths]),
    ]);
    state.deathQueue.set(
      [...new Set([...state.deathQueue(), ...names])].filter((name) =>
        state.aliveNames().includes(name),
      ),
    );
    this.processDeathQueue(destination);
  }

  private processDeathQueue(destination: DeathDestination): void {
    const { state, rules } = this;
    const angelCanWin = !state.firstVillageVoteDone() ||
      (destination === 'morning' && state.nightNumber() === 1);
    // Un choix du MJ peut interrompre la file, qui reprend ensuite au même point.
    while (state.deathQueue().length) {
      const next = state.deathQueue()[0];
      const angelWins = angelCanWin && state.roleFor(next).id === 'ange';
      const servant = state
        .assignments()
        .find(
          (player) =>
            state.aliveNames().includes(player.name) &&
            state.roleFor(player.name).id === 'servante-devouee',
        );
      if (
        !angelWins &&
        state.deathQueueCause() === 'vote' &&
        next === state.eliminatedPlayerName() &&
        next !== state.servanteDeclinedVictim() &&
        servant &&
        !state.lovers().includes(servant.name)
      ) {
        state.pendingServante.set(servant.name);
        state.eliminatedPlayerName.set(next);
        rules.setPhase('servante-choice');
        return;
      }
      const [name, ...remaining] = state.deathQueue();
      state.deathQueue.set(remaining);
      if (!state.aliveNames().includes(name)) continue;
      this.markDead(name);
      if (angelWins) {
        if (destination === 'result') this.completeVillageVote();
        this.finishGame('L’Ange remporte la partie en se faisant éliminer au premier tour.');
        return;
      }
      this.applyDeathEffects(name);
      if (state.captain() === name && state.aliveNames().length) {
        state.eliminatedPlayerName.set(name);
        state.successionReturnsToMorning.set(destination === 'morning');
        state.successionMessage.set(`${name} était capitaine. Il ou elle désigne son successeur.`);
        rules.setPhase('captain-successor');
        return;
      }
      if (state.captain() === name) state.captain.set(null);
      if (
        state.roleFor(name).id === 'chasseur' &&
        state.hunterEligibleDeaths().includes(name) &&
        !state.hunterUsed().includes(name) &&
        state.aliveNames().length
      ) {
        state.pendingHunter.set(name);
        rules.setPhase('hunter-shot');
        return;
      }
    }
    if (destination === 'result') this.completeVillageVote();
    if (destination === 'morning' && state.nightNumber() === 1 && state.firstVillageVoteDone())
      this.downgradeAngel();
    if (this.checkVictory()) return;
    if (destination === 'morning' && rules.prepareMorning()) return;
    rules.setPhase(destination);
    if (destination === 'result')
      state.resultMessage.set(`${state.eliminatedPlayerName() ?? 'Le joueur'} a été éliminé.`);
  }

  private markDead(name: string): void {
    this.state.aliveNames.set(this.state.aliveNames().filter((player) => player !== name));
    this.state.deadNames.update((dead) => [...new Set([...dead, name])]);
  }

  private applyDeathEffects(name: string): void {
    const { state, rules } = this;
    const child = state.mentorByName()[name];
    if (child && state.aliveNames().includes(child))
      state.roleOverrides.update((overrides) => ({ ...overrides, [child]: rules.basicWolf }));
    if (state.lovers().includes(name)) {
      const partner = state.lovers().find((lover) => lover !== name);
      if (partner && state.aliveNames().includes(partner))
        state.deathQueue.set([...state.deathQueue(), partner]);
    }
    if (
      state.deathQueueCause() === 'night' &&
      name === state.nightVictim() &&
      state.roleFor(name).id === 'chevalier-epee-rouillee'
    ) {
      const ordered = [...state.assignments()].sort((a, b) => a.cardIndex - b.cardIndex);
      const start = ordered.findIndex((player) => player.name === name);
      for (let step = 1; step < ordered.length; step++) {
        const next = ordered[(start + step) % ordered.length];
        if (state.aliveNames().includes(next.name) && rules.isWolfAligned(next.name)) {
          state.infectedNames.update((infected) => [...new Set([...infected, next.name])]);
          break;
        }
      }
    }
  }

  shootWithHunter(target: string): void {
    const hunter = this.state.pendingHunter();
    if (!hunter || !target || target === hunter || !this.state.aliveNames().includes(target))
      return;
    this.state.hunterUsed.update((used) => [...used, hunter]);
    this.state.pendingHunter.set(null);
    this.state.deathQueue.set([...this.state.deathQueue(), target]);
    this.processDeathQueue(this.state.deathQueueCause() === 'vote' ? 'result' : 'morning');
  }

  takeServanteRole(): void {
    const servant = this.state.pendingServante();
    const eliminated = this.state.eliminatedPlayerName();
    if (!servant || !eliminated) return;
    const takenRole = this.state.roleFor(eliminated);
    this.state.roleOverrides.update((overrides) => ({ ...overrides, [servant]: takenRole }));
    this.rules.resetTakenRolePower(takenRole.id, servant);
    this.state.servanteDeclinedVictim.set(null);
    this.state.pendingServante.set(null);
    this.state.deathQueue.set(this.state.deathQueue().filter((name) => name !== eliminated));
    this.markDead(eliminated);
    this.processDeathQueue(this.state.deathQueueCause() === 'vote' ? 'result' : 'morning');
  }

  declineServanteRole(): void {
    this.state.servanteDeclinedVictim.set(this.state.eliminatedPlayerName());
    this.state.pendingServante.set(null);
    this.processDeathQueue(this.state.deathQueueCause() === 'vote' ? 'result' : 'morning');
  }

  eliminatePlayer(name: string): void {
    this.state.eliminatedPlayerName.set(name);
    this.resolveDeaths([name], 'vote', 'result');
  }

  completeVillageVote(): void {
    const { state } = this;
    state.secondVoteInProgress.set(false);
    if (state.firstVillageVoteDone()) return;
    state.firstVillageVoteDone.set(true);
    if (state.nightNumber() > 0) this.downgradeAngel();
  }

  chooseSuccessor(name: string): void {
    if (!this.state.aliveNames().includes(name)) return;
    this.state.captain.set(name);
    if (this.state.successionReturnsToMorning()) {
      this.state.successionMessage.set(`${name} reprend la médaille de capitaine.`);
      this.processDeathQueue('morning');
      return;
    }
    this.state.resultMessage.set(
      `${this.state.eliminatedPlayerName()} a été éliminé. ${name} reprend la médaille de capitaine.`,
    );
    this.processDeathQueue('result');
  }

  // Conditions de victoire
  private checkVictory(): boolean {
    const { state, rules } = this;
    const alive = state.aliveNames();
    if (alive.length === 1 && state.roleFor(alive[0]).id === 'loup-garou-blanc')
      return this.finishGame('Le Loup-Garou Blanc est le dernier survivant et remporte la partie.');
    const sectarian = state
      .assignments()
      .find(
        (player) =>
          alive.includes(player.name) && state.roleFor(player.name).id === 'abominable-sectaire',
      );
    if (sectarian && state.sectarianGroup()) {
      const opposing = Object.entries(state.villageGroups())
        .filter(([, group]) => group !== state.sectarianGroup())
        .map(([name]) => name);
      if (opposing.length && opposing.every((name) => !alive.includes(name)))
        return this.finishGame(`${sectarian.name}, l’Abominable Sectaire, remporte la partie.`);
    }
    const livingLovers = state.lovers().filter((name) => alive.includes(name));
    if (
      alive.length === 2 &&
      livingLovers.length === 2 &&
      livingLovers.some((name) => state.roleFor(name).team === 'loup')
    )
      return this.finishGame('Les deux amoureux remportent la partie ensemble.');
    const wolves = alive.filter((name) => rules.isWolfAligned(name)).length;
    const villagers = alive.length - wolves;
    if (!wolves) return this.finishGame('Le village a éliminé tous les loups-garous.');
    if (!villagers) return this.finishGame('Les loups-garous ont éliminé le dernier villageois.');
    return false;
  }

  // Fin de partie et changement de rôle de l’Ange après le tour d’ouverture
  private finishGame(message: string): boolean {
    this.state.winnerMessage.set(message);
    this.rules.setPhase('finished');
    return true;
  }

  private downgradeAngel(): void {
    for (const player of this.state.assignments()) {
      if (
        this.state.aliveNames().includes(player.name) &&
        this.state.roleFor(player.name).id === 'ange'
      ) {
        this.state.roleOverrides.update((overrides) => ({
          ...overrides,
          [player.name]: this.rules.simpleVillager,
        }));
      }
    }
  }
}
