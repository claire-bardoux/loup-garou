import type { Signal, WritableSignal } from '@angular/core';
import type { Role } from '../../models /role.model';
import type { NightCall } from './night-calls';

interface NightPowerState {
  roleFor(name: string): Role;
  readonly assignments: Signal<readonly { name: string }[]>;
  readonly selectedTargets: Signal<readonly string[]>;
  readonly foxGroupNames: Signal<readonly string[]>;
  readonly aliveNames: Signal<readonly string[]>;
  readonly witchKillMode: Signal<boolean>;
  readonly reserveSelection: Signal<string | null>;
  readonly reserveCards: Signal<readonly Role[]>;
  readonly dogWolfChoice: Signal<'village' | 'loup' | null>;
  readonly jesterSign: Signal<string>;
  readonly villageGroups: Signal<Readonly<Record<string, 'A' | 'B'>>>;

  readonly sectarianGroup: WritableSignal<'A' | 'B' | null>;
  readonly mentorByName: WritableSignal<Record<string, string>>;
  readonly lovers: WritableSignal<string[]>;
  readonly nightVictim: WritableSignal<string | null>;
  readonly wolfVictims: WritableSignal<string[]>;
  readonly roleOverrides: WritableSignal<Record<string, Role>>;
  readonly comedianNightsPlayed: WritableSignal<number>;
  readonly comedianRolesUsed: WritableSignal<string[]>;
  readonly comedianBorrowed: WritableSignal<Record<string, Role>>;
  readonly comedianCurrentNightRole: WritableSignal<Role | null>;
  readonly jesterSignSet: WritableSignal<boolean>;
  readonly poisonedPlayer: WritableSignal<string | null>;
  readonly witchPoisonUsed: WritableSignal<boolean>;
  readonly witchHealUsed: WritableSignal<boolean>;
  readonly savedVictim: WritableSignal<boolean>;
  readonly foxFoundWolf: WritableSignal<boolean | null>;
  readonly foxPowerLost: WritableSignal<boolean>;
  readonly nightActionMessage: WritableSignal<string>;
  readonly servanteFirstNightRole: WritableSignal<string | null>;
}

export class NightPowers {
  constructor(
    private readonly state: NightPowerState,
    private readonly basicWolf: Role,
    private readonly simpleVillager: Role,
    private readonly isWolfAligned: (name: string) => boolean,
  ) {}

  canConfirm(call: NightCall | null): boolean {
    const { state } = this;
    if (!call) return false;
    switch (call.action) {
      case 'fox':
        return state.selectedTargets().length === 1 && state.foxGroupNames().length === 3;
      case 'witch':
        return !state.witchKillMode() || state.selectedTargets().length === 1;
      case 'thief':
      case 'comedian':
        return !!state.reserveSelection();
      case 'dog-wolf':
        return !!state.dogWolfChoice();
      case 'judge':
        return state.jesterSign().trim().length > 0;
      case 'sectarian':
        return (
          !!state.sectarianGroup() &&
          state.assignments().every(({ name }) => !!state.villageGroups()[name])
        );
      default:
        return state.selectedTargets().length === call.targets;
    }
  }

  confirm(call: NightCall): boolean {
    const { state } = this;
    if (!this.canConfirm(call) || (call.action === 'fox' && state.foxFoundWolf() === null))
      return false;

    const actorName =
      call.id === 'comedien-pouvoir'
        ? state
            .assignments()
            .find(
              (player) =>
                state.aliveNames().includes(player.name) &&
                state.roleFor(player.name).id === 'comedien',
            )?.name
        : state.assignments().find((player) => state.roleFor(player.name).id === call.id)?.name;
    if (call.action === 'mentor' && actorName)
      state.mentorByName.update((mentors) => ({
        ...mentors,
        [actorName]: state.selectedTargets()[0],
      }));
    if (call.action === 'cupidon') state.lovers.set([...state.selectedTargets()]);
    if (call.action === 'wolves') {
      const victim = state.selectedTargets()[0] ?? null;
      state.nightVictim.set(victim);
    }
    if (call.action === 'white-wolf' || call.action === 'grand-wolf') {
      const victim = state.selectedTargets()[0];
      if (victim) state.wolfVictims.update((victims) => [...new Set([...victims, victim])]);
    }
    if (call.action === 'dog-wolf' && actorName) {
      const role = state.dogWolfChoice() === 'loup' ? this.basicWolf : this.simpleVillager;
      state.roleOverrides.update((overrides) => ({ ...overrides, [actorName]: role }));
    }
    if (call.action === 'thief' && actorName) {
      const selected = state.reserveCards().find((role) => role.id === state.reserveSelection());
      if (selected)
        state.roleOverrides.update((overrides) => ({ ...overrides, [actorName]: selected }));
    }
    if (call.action === 'comedian' && actorName) {
      const selected = state.reserveCards().find((role) => role.id === state.reserveSelection());
      if (selected) {
        state.comedianNightsPlayed.update((nights) => nights + 1);
        state.comedianRolesUsed.update((used) => [...used, selected.id]);
        state.comedianBorrowed.update((roles) => ({ ...roles, [actorName]: selected }));
        state.comedianCurrentNightRole.set(selected);
      }
    }
    if (call.action === 'judge') {
      state.jesterSignSet.set(true);
    }
    if (call.action === 'sectarian' && actorName)
      state.sectarianGroup.set(state.villageGroups()[actorName] ?? null);
    if (call.action === 'witch' && state.witchKillMode()) {
      state.poisonedPlayer.set(state.selectedTargets()[0] ?? null);
      state.witchPoisonUsed.set(true);
    }
    if (call.action === 'fox' && call.id === 'renard' && state.foxFoundWolf() === false) {
      state.foxPowerLost.set(true);
    }
    if (call.firstNightOnly && state.servanteFirstNightRole() === call.id)
      state.servanteFirstNightRole.set(null);
    return true;
  }

  revealFoxResult(call: NightCall | null): void {
    const { state } = this;
    if (!call || call.action !== 'fox' || !this.canConfirm(call) || state.foxFoundWolf() !== null)
      return;

    const group = state.foxGroupNames();
    const wolfFound = group.some((name) => this.isWolfAligned(name));
    state.foxFoundWolf.set(wolfFound);
    if (call.id === 'renard') {
      state.nightActionMessage.set(
        wolfFound
          ? 'Au moins un Loup-Garou parmi ces trois voisins : le Renard pourra réutiliser son pouvoir une nuit suivante.'
          : 'Aucun Loup-Garou parmi ces trois voisins : le Renard perd son pouvoir et ces joueurs sont innocents selon cette information.',
      );
    } else {
      state.nightActionMessage.set(
        wolfFound
          ? 'Au moins un Loup-Garou parmi ces trois voisins : le Comédien réussit son pouvoir emprunté.'
          : 'Aucun Loup-Garou parmi ces trois voisins : le Comédien peut considérer ces joueurs innocents selon cette information.',
      );
    }
  }

  saveVictim(): void {
    this.state.savedVictim.set(true);
    this.state.witchHealUsed.set(true);
  }
}
