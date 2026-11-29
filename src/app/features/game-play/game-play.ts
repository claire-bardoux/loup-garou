import { Component, computed, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Role } from '../../models /role.model';
import { ROLES } from '../../data/roles';
import { GameSession } from '../game-setup/game-session';
import { Eliminations } from './eliminations';
import { GameStepHistory } from './game-step-history';
import { availableComedianCards, prepareNightCalls, type NightCall } from './night-calls';
import { NightPowers } from './night-powers';
import { tallyCaptainElection, tallyVillageVote } from './vote-tally';

type PlayPhase =
  | 'sleep'
  | 'night'
  | 'bear-neighbors'
  | 'morning'
  | 'captain'
  | 'vote'
  | 'captain-tiebreak'
  | 'captain-successor'
  | 'hunter-shot'
  | 'servante-choice'
  | 'result'
  | 'finished';
const ROLE_BY_ID = new Map(ROLES.map((role) => [role.id, role]));
const SIMPLE_VILLAGER = ROLE_BY_ID.get('simple-villageois')!;
const BASIC_WOLF = ROLE_BY_ID.get('loup-garou')!;

@Component({
  selector: 'app-game-play',
  standalone: true,
  imports: [RouterLink],
  providers: [GameStepHistory],
  templateUrl: './game-play.html',
  styleUrl: './game-play.css',
})
export class GamePlay {
  private readonly session = inject(GameSession);
  private readonly router = inject(Router);
  private readonly history = inject(GameStepHistory);
  readonly assignments = this.session.playerAssignments;
  readonly reserveCards = this.session.reserveCards;
  private readonly startsWithDebate = this.assignments().some(({ role }) => role.id === 'ange');
  readonly phase = this.history.track<PlayPhase>('phase', this.startsWithDebate ? 'morning' : 'sleep');
  readonly nightNumber = this.history.track('nightNumber', this.startsWithDebate ? 0 : 1);
  readonly openingDebate = computed(() => this.nightNumber() === 0);

  // Fenêtres et sélections pendant l’appel d’un rôle
  readonly activeCallId = this.history.track<string | null>('activeCallId', null);
  readonly selectedTargets = this.history.track<string[]>('selectedTargets', []);
  readonly revealedPlayerRole = this.history.track<{ name: string; role: Role } | null>(
    'revealedPlayerRole',
    null,
  );
  readonly roleHasBeenRevealed = this.history.track('roleHasBeenRevealed', false);
  readonly roleRosterOpen = this.history.track('roleRosterOpen', false);
  readonly reserveSelection = this.history.track<string | null>('reserveSelection', null);
  readonly dogWolfChoice = this.history.track<'village' | 'loup' | null>('dogWolfChoice', null);

  // État des joueurs et des pouvoirs de rôle
  readonly calledIds = this.history.track<string[]>('calledIds', []);
  readonly aliveNames = this.history.track(
    'aliveNames',
    this.assignments().map((player) => player.name),
  );
  readonly roleOverrides = this.history.track<Record<string, Role>>('roleOverrides', {});
  readonly deadNames = this.history.track<string[]>('deadNames', []);
  readonly lovers = this.history.track<string[]>('lovers', []);
  readonly mentorByName = this.history.track<Record<string, string>>('mentorByName', {});
  readonly infectedNames = this.history.track<string[]>('infectedNames', []);
  /** Joueurs convertis dans le camp des loups sans perdre leur pouvoir nocturne. */
  readonly wolfAlignedNames = this.history.track<string[]>('wolfAlignedNames', []);
  readonly infectedPowerRoles = this.history.track<Record<string, Role>>('infectedPowerRoles', {});
  readonly infectedDeathsTonight = this.history.track<string[]>('infectedDeathsTonight', []);
  readonly wolfVictims = this.history.track<string[]>('wolfVictims', []);
  readonly hunterUsed = this.history.track<string[]>('hunterUsed', []);
  readonly witchHealUsed = this.history.track('witchHealUsed', false);
  readonly witchPoisonUsed = this.history.track('witchPoisonUsed', false);
  readonly foxPowerLost = this.history.track('foxPowerLost', false);
  readonly foxFoundWolf = this.history.track<boolean | null>('foxFoundWolf', null);
  readonly foxNeighborNames = this.history.track<string[]>('foxNeighborNames', []);
  readonly bearNeighborNames = this.history.track<string[]>('bearNeighborNames', []);
  readonly secondVoteReady = this.history.track<string[]>('secondVoteReady', []);
  readonly comedianRolesUsed = this.history.track<string[]>('comedianRolesUsed', []);
  readonly comedianBorrowed = this.history.track<Record<string, Role>>('comedianBorrowed', {});
  readonly comedianCurrentNightRole = this.history.track<Role | null>(
    'comedianCurrentNightRole',
    null,
  );
  readonly comedianNightsPlayed = this.history.track('comedianNightsPlayed', 0);
  readonly jesterSignSet = this.history.track('jesterSignSet', false);
  readonly jesterSign = this.history.track('jesterSign', '');
  readonly secondVoteUsed = this.history.track('secondVoteUsed', false);
  readonly secondVoteInProgress = this.history.track('secondVoteInProgress', false);
  readonly villageGroups = this.history.track<Record<string, 'A' | 'B'>>('villageGroups', {});
  readonly sectarianGroup = this.history.track<'A' | 'B' | null>('sectarianGroup', null);

  // Éliminations en cours et fin de partie
  readonly winnerMessage = this.history.track('winnerMessage', '');
  readonly pendingHunter = this.history.track<string | null>('pendingHunter', null);
  readonly pendingServante = this.history.track<string | null>('pendingServante', null);
  readonly servanteDeclinedVictim = this.history.track<string | null>('servanteDeclinedVictim', null);
  readonly servanteFirstNightRole = this.history.track<string | null>('servanteFirstNightRole', null);
  readonly deathQueue = this.history.track<string[]>('deathQueue', []);
  readonly deathQueueCause = this.history.track<'night' | 'vote' | 'power'>('deathQueueCause', 'night');
  readonly hunterEligibleDeaths = this.history.track<string[]>('hunterEligibleDeaths', []);

  // Nuit — victime des loups, potions et infection
  readonly nightVictim = this.history.track<string | null>('nightVictim', null);
  readonly wolvesPassed = this.history.track('wolvesPassed', false);
  readonly savedVictim = this.history.track('savedVictim', false);
  readonly poisonedPlayer = this.history.track<string | null>('poisonedPlayer', null);
  readonly witchKillMode = this.history.track('witchKillMode', false);
  readonly victimInfected = this.history.track('victimInfected', false);
  readonly infectionUsed = this.history.track('infectionUsed', false);

  // Votes — bulletins, seconds tours et départage
  readonly captain = this.history.track<string | null>('captain', null);
  readonly captainVotes = this.history.track<Record<string, number>>('captainVotes', {});
  readonly captainBallots = this.history.track('captainBallots', 0);
  readonly captainVoteHistory = this.history.track<string[]>('captainVoteHistory', []);
  readonly captainElectionRound = this.history.track('captainElectionRound', 0);
  readonly captainRunoffCandidates = this.history.track<string[]>('captainRunoffCandidates', []);
  readonly captainElectionMessage = this.history.track('captainElectionMessage', '');
  readonly villageVotes = this.history.track<Record<string, number>>('villageVotes', {});
  readonly villageBallots = this.history.track('villageBallots', 0);
  readonly villageVoterIndex = this.history.track('villageVoterIndex', 0);
  readonly villageVoteHistory = this.history.track<Array<{ target: string; voter: string; weight: number }>>(
    'villageVoteHistory',
    [],
  );
  readonly villageRunoff = this.history.track('villageRunoff', false);
  readonly villageRunoffCandidates = this.history.track<string[]>('villageRunoffCandidates', []);
  readonly tiedCandidates = this.history.track<string[]>('tiedCandidates', []);
  readonly eliminatedPlayerName = this.history.track<string | null>('eliminatedPlayerName', null);
  readonly resultMessage = this.history.track('resultMessage', '');
  readonly successionMessage = this.history.track('successionMessage', '');
  readonly successionReturnsToMorning = this.history.track('successionReturnsToMorning', false);
  readonly infoMessage = this.history.track('infoMessage', '');
  readonly nightActionMessage = this.history.track('nightActionMessage', '');
  readonly firstVillageVoteDone = this.history.track('firstVillageVoteDone', false);

  readonly roleFor = (name: string): Role =>
    this.roleOverrides()[name] ??
    this.assignments().find((player) => player.name === name)?.role ??
    SIMPLE_VILLAGER;

  private readonly eliminations = new Eliminations(this, {
    basicWolf: BASIC_WOLF,
    simpleVillager: SIMPLE_VILLAGER,
    isWolfAligned: (name) => this.isWolfAligned(name),
    resetTakenRolePower: (roleId, holder) => this.resetTakenRolePower(roleId, holder),
    prepareMorning: () => this.prepareMorning(),
    setPhase: (phase) => this.phase.set(phase),
  });

  private readonly nightPowers = new NightPowers(this, BASIC_WOLF, SIMPLE_VILLAGER, (name) =>
    this.isWolfAligned(name),
  );

  // Nuit — ordre d’appel et pouvoirs disponibles
  readonly calls = computed(() =>
    prepareNightCalls({
      basicWolf: BASIC_WOLF,
      assignments: this.assignments,
      roleFor: this.roleFor,
      infectedPowerRoles: this.infectedPowerRoles,
      isWolfAligned: (name) => this.isWolfAligned(name),
      aliveNames: this.aliveNames,
      deadNames: this.deadNames,
      infectedDeathsTonight: this.infectedDeathsTonight,
      nightNumber: this.nightNumber,
      servanteFirstNightRole: this.servanteFirstNightRole,
      comedianNightsPlayed: this.comedianNightsPlayed,
      reserveCards: this.reserveCards,
      comedianRolesUsed: this.comedianRolesUsed,
      comedianCurrentNightRole: this.comedianCurrentNightRole,
      calledIds: this.calledIds,
      foxPowerLost: this.foxPowerLost,
      nightVictim: this.nightVictim,
      wolvesPassed: this.wolvesPassed,
      wolfVictims: this.wolfVictims,
      savedVictim: this.savedVictim,
      infectionUsed: this.infectionUsed,
      witchHealUsed: this.witchHealUsed,
      witchPoisonUsed: this.witchPoisonUsed,
    }),
  );
  readonly otherRoles = computed(() =>
    this.assignments()
      .filter(
        ({ name }) =>
          !this.calls().some(
            (call) =>
              call.id === (this.infectedPowerRoles()[name]?.id ?? this.roleFor(name).id) ||
              (call.id === 'loups' && this.isWolfAligned(name)),
          ),
      )
      .map(({ name }) => ({ name, role: this.roleFor(name) })),
  );
  readonly currentCall = computed(
    () => this.calls().find((call) => call.id === this.activeCallId()) ?? null,
  );
  readonly selectableReserveCards = computed(() => {
    const action = this.currentCall()?.action;
    if (action === 'comedian') {
      return availableComedianCards(
        this.reserveCards(),
        this.comedianRolesUsed(),
        this.nightNumber(),
      );
    }
    return action === 'thief' ? this.reserveCards() : [];
  });

  // Jour — voisins du Montreur d’Ours
  readonly bearName = computed(
    () =>
      this.assignments().find(
        (player) =>
          this.aliveNames().includes(player.name) &&
          (this.roleFor(player.name).id === 'montreur-ours' ||
            this.infectedPowerRoles()[player.name]?.id === 'montreur-ours'),
      )?.name ?? null,
  );
  readonly bearNeighborCandidates = computed(() =>
    this.aliveNames().filter((name) => name !== this.bearName()),
  );
  readonly canConfirmBearNeighbors = computed(() =>
    this.bearNeighborCandidates().length === 1
      ? this.bearNeighborNames().length === 1
      : this.bearNeighborNames().length === 2,
  );

  // Cibles proposées dans les fenêtres des pouvoirs nocturnes
  readonly foxNeighborCandidates = computed(() =>
    this.aliveNames().filter(
      (name) => name !== this.selectedTargets()[0] && !this.infectedDeathsTonight().includes(name),
    ),
  );
  readonly foxGroupNames = computed(() => {
    const center = this.selectedTargets()[0];
    const neighbors = this.foxNeighborNames();
    const eligible = this.aliveNames().filter(
      (name) => !this.infectedDeathsTonight().includes(name),
    );
    return center &&
      eligible.includes(center) &&
      neighbors.length === 2 &&
      new Set([center, ...neighbors]).size === 3 &&
      neighbors.every((name) => eligible.includes(name))
      ? [neighbors[0], center, neighbors[1]]
      : [];
  });
  readonly targetNames = computed(() => {
    const call = this.currentCall();
    const actorName = call && call.id !== 'loups' ? this.actorForCall(call) : null;
    return this.aliveNames()
      .filter((name) => !this.infectedDeathsTonight().includes(name))
      .filter((name) => {
        if (
          name === actorName &&
          call?.action !== 'fox' &&
          call?.action !== 'cupidon' &&
          !(call?.action === 'witch' && this.witchKillMode())
        )
          return false;
        if (call?.action === 'wolves' || call?.action === 'grand-wolf') {
          return (
            !this.isWolfAligned(name) &&
            !this.wolfVictims().includes(name) &&
            name !== this.nightVictim()
          );
        }
        return true;
      });
  });
  readonly votedPlayer = computed(() => {
    const name = this.eliminatedPlayerName();
    return name ? { name, role: this.roleFor(name) } : null;
  });
  readonly completedCalls = computed(() => {
    const called = this.calledIds();
    // Les anciennes sauvegardes pouvaient valider l’appel des loups sans choisir de victime.
    return this.nightNumber() === 1 && !this.nightVictim() && !this.wolvesPassed()
      ? called.filter((id) => id !== 'loups')
      : called;
  });
  readonly remainingCalls = computed(() =>
    this.calls().filter((call) => !this.completedCalls().includes(call.id)),
  );
  readonly dayDeaths = computed(() => {
    const victim = this.victimInfected() || this.savedVictim() ? null : this.nightVictim();
    const deaths = [
      ...this.wolfVictims(),
      ...this.infectedDeathsTonight(),
      victim,
      this.poisonedPlayer(),
    ].filter((name): name is string => !!name);
    return [...new Set(deaths)];
  });
  readonly validTargetCount = computed(() =>
    this.currentCall()?.action === 'witch' && this.witchKillMode()
      ? 1
      : (this.currentCall()?.targets ?? 0),
  );
  readonly captainCandidates = computed(() =>
    this.captainElectionRound() > 0 ? this.captainRunoffCandidates() : this.aliveNames(),
  );
  readonly currentVoter = computed(() => this.aliveNames()[this.villageVoterIndex()] ?? null);
  readonly villageCandidates = computed(() =>
    this.villageRunoff() ? this.villageRunoffCandidates() : this.aliveNames(),
  );
  readonly canConfirmCall = computed(() => this.nightPowers.canConfirm(this.currentCall()));
  readonly canRequestSecondVote = computed(
    () =>
      this.phase() === 'result' &&
      !this.secondVoteUsed() &&
      this.jesterSignSet() &&
      this.assignments().some(
        (player) =>
          this.aliveNames().includes(player.name) && this.roleFor(player.name).id === 'juge-begue',
      ),
  );

  constructor() {
    if (!this.history.start()) void this.router.navigate(['/game-setup']);
  }

  goBack(): void {
    this.history.back();
  }

  // Nuit — ouverture de la phase nocturne
  startNight(): void {
    this.history.advance(() => {
      this.infectedDeathsTonight.set(
        this.infectedNames().filter((name) => this.aliveNames().includes(name)),
      );
      this.infectedNames.set([]);
      this.phase.set('night');
    });
  }

  // Fenêtres — ouverture d’un appel, choix et révélation privée
  openCall(id: string): void {
    if (!this.remainingCalls().some((call) => call.id === id)) return;
    this.history.advance(() => {
      this.activeCallId.set(id);
      this.selectedTargets.set([]);
      this.revealedPlayerRole.set(null);
      this.roleHasBeenRevealed.set(false);
      this.witchKillMode.set(false);
      this.foxNeighborNames.set([]);
      this.reserveSelection.set(null);
      this.dogWolfChoice.set(null);
    });
  }

  selectReserve(roleId: string): void {
    if (this.selectableReserveCards().some((role) => role.id === roleId)) {
      this.reserveSelection.set(roleId);
    }
  }

  chooseDogWolfCamp(camp: 'village' | 'loup'): void {
    this.dogWolfChoice.set(camp);
  }

  toggleTarget(name: string): void {
    const max = this.validTargetCount();
    const selected = this.selectedTargets();
    if (this.currentCall()?.action === 'fox' && this.foxFoundWolf() !== null) return;
    if (selected.includes(name)) {
      this.selectedTargets.set(selected.filter((item) => item !== name));
      if (this.currentCall()?.action === 'fox') this.foxNeighborNames.set([]);
    } else if (max > 0 && selected.length < max) {
      this.selectedTargets.set([...selected, name]);
      if (this.currentCall()?.action === 'fox') this.foxNeighborNames.set([]);
    } else if (this.currentCall()?.id === 'sorciere') this.poisonedPlayer.set(name);
  }

  showSelectedRole(): void {
    const selectedName = this.selectedTargets()[0];
    const target = this.assignments().find((player) => player.name === selectedName);
    if (target) {
      this.roleHasBeenRevealed.set(true);
      this.history.advance(() => {
        this.revealedPlayerRole.set({ name: target.name, role: this.roleFor(target.name) });
      });
    }
  }

  // Nuit — confirmation du pouvoir et fermeture de la fenêtre
  confirmCall(infect = false): void {
    this.history.advance(() => this.finishCall(infect));
  }

  private finishCall(infect: boolean): void {
    const call = this.currentCall();
    if (infect && call?.action !== 'infect') return;
    if (!call || !this.nightPowers.confirm(call)) return;
    if (infect) {
      this.infectionUsed.set(true);
      this.victimInfected.set(true);
    }
    this.completeCall(call.id);
  }

  skipWolfVictim(): void {
    if (this.currentCall()?.action !== 'wolves') return;
    this.history.advance(() => {
      this.wolvesPassed.set(true);
      this.completeCall('loups');
    });
  }

  private completeCall(id: string): void {
    this.calledIds.update((ids) => (ids.includes(id) ? ids : [...ids, id]));
    this.activeCallId.set(null);
    this.selectedTargets.set([]);
    this.foxNeighborNames.set([]);
    this.revealedPlayerRole.set(null);
    this.roleHasBeenRevealed.set(false);
  }

  revealFoxResult(): void {
    this.history.advance(() => this.nightPowers.revealFoxResult(this.currentCall()));
  }

  skipFox(): void {
    const call = this.currentCall();
    if (!call || call.action !== 'fox') return;
    this.history.advance(() => {
      this.calledIds.set([...this.calledIds(), call.id]);
      this.activeCallId.set(null);
      this.selectedTargets.set([]);
      this.foxNeighborNames.set([]);
      this.foxFoundWolf.set(null);
    });
  }

  toggleFoxNeighbor(name: string): void {
    const center = this.selectedTargets()[0];
    if (
      !center ||
      name === center ||
      !this.aliveNames().includes(name) ||
      this.infectedDeathsTonight().includes(name)
    )
      return;
    const selected = this.foxNeighborNames();
    if (selected.includes(name))
      this.foxNeighborNames.set(selected.filter((neighbor) => neighbor !== name));
    else if (selected.length < 2) this.foxNeighborNames.set([...selected, name]);
  }

  // Jour — choix des voisins du Montreur d’Ours avant le bilan
  toggleBearNeighbor(name: string): void {
    const bear = this.assignments().find(
      (player) =>
        this.aliveNames().includes(player.name) &&
        (this.roleFor(player.name).id === 'montreur-ours' ||
          this.infectedPowerRoles()[player.name]?.id === 'montreur-ours'),
    )?.name;
    if (!bear || name === bear || !this.aliveNames().includes(name)) return;
    const selected = this.bearNeighborNames();
    if (selected.includes(name))
      this.bearNeighborNames.set(selected.filter((neighbor) => neighbor !== name));
    else if (selected.length < 2) this.bearNeighborNames.set([...selected, name]);
  }

  confirmBearNeighbors(): void {
    if (!this.canConfirmBearNeighbors()) return;
    this.history.advance(() => {
      this.infoMessage.set(this.bearAnnouncement());
      this.phase.set('morning');
    });
  }

  private isWolfAligned(name: string): boolean {
    const role = this.roleFor(name);
    return (
      this.wolfAlignedNames().includes(name) ||
      role.team === 'loup' ||
      role.id === 'loup-garou-blanc'
    );
  }

  // Nuit — actions de la Sorcière et du Père des Loups
  markVictimSaved(): void {
    if (this.currentCall()?.action === 'witch') this.nightPowers.saveVictim();
  }

  enterWitchKillMode(): void {
    if (this.currentCall()?.action !== 'witch') return;
    this.history.advance(() => {
      this.witchKillMode.set(true);
      this.selectedTargets.set([]);
    });
  }

  infectVictim(): void {
    this.confirmCall(true);
  }

  doNothingAsWitch(): void {
    this.history.advance(() => {
      this.poisonedPlayer.set(null);
      this.finishCall(false);
    });
  }

  // Jour — résolution de la nuit et annonce du Montreur d’Ours
  goToMorning(): void {
    if (this.remainingCalls().length) return;
    this.history.advance(() => {
      if (this.victimInfected() && !this.savedVictim() && this.nightVictim()) {
        const victim = this.nightVictim()!;
        this.infectedPowerRoles.update((roles) => ({ ...roles, [victim]: this.roleFor(victim) }));
        this.roleOverrides.update((overrides) => ({ ...overrides, [victim]: BASIC_WOLF }));
        this.wolfAlignedNames.update((names) => [...new Set([...names, victim])]);
      }
      this.eliminations.resolveDeaths(this.dayDeaths(), 'night', 'morning');
    });
  }

  private bearAnnouncement(): string {
    const bear = this.assignments().find((player) => player.name === this.bearName());
    if (!bear) return this.infoMessage();
    if (this.isWolfAligned(bear.name))
      return 'Le Montreur d’Ours grogne : infecté, il sent les Loups-Garous autour de lui.';
    return this.bearNeighborNames().some((name) => this.isWolfAligned(name))
      ? 'Le Montreur d’Ours grogne : au moins un de ses voisins vivants est un loup.'
      : 'Le Montreur d’Ours ne grogne pas.';
  }

  private beginBearNeighborSelection(): boolean {
    if (!this.bearName()) return false;
    this.bearNeighborNames.set([]);
    this.phase.set('bear-neighbors');
    return true;
  }

  private prepareMorning(): boolean {
    if (this.beginBearNeighborSelection()) return true;
    this.infoMessage.set(this.bearAnnouncement());
    return false;
  }

  // Choix qui reprennent le traitement des éliminations
  shootWithHunter(target: string): void {
    this.history.advance(() => this.eliminations.shootWithHunter(target));
  }

  takeServanteRole(): void {
    this.history.advance(() => this.eliminations.takeServanteRole());
  }

  declineServanteRole(): void {
    this.history.advance(() => this.eliminations.declineServanteRole());
  }

  chooseSuccessor(name: string): void {
    this.history.advance(() => this.eliminations.chooseSuccessor(name));
  }

  private resetTakenRolePower(roleId: string, holder: string): void {
    const firstNightRoles = [
      'voleur',
      'enfant-sauvage',
      'chien-loup',
      'cupidon',
      'juge-begue',
      'abominable-sectaire',
      'deux-soeurs',
      'trois-freres',
    ];
    if (firstNightRoles.includes(roleId)) this.servanteFirstNightRole.set(roleId);
    if (roleId === 'sorciere') {
      this.witchHealUsed.set(false);
      this.witchPoisonUsed.set(false);
    }
    if (roleId === 'renard') {
      this.foxPowerLost.set(false);
      this.foxFoundWolf.set(null);
    }
    if (roleId === 'juge-begue') {
      this.jesterSignSet.set(false);
      this.jesterSign.set('');
      this.secondVoteUsed.set(false);
      this.secondVoteInProgress.set(false);
      this.secondVoteReady.set([]);
    }
    if (roleId === 'abominable-sectaire') {
      this.villageGroups.set({});
      this.sectarianGroup.set(null);
    }
    if (roleId === 'chasseur')
      this.hunterUsed.update((used) => used.filter((name) => name !== holder));
    if (roleId === 'enfant-sauvage')
      this.mentorByName.update((mentors) => {
        const { [holder]: _previousMentor, ...remainingMentors } = mentors;
        return remainingMentors;
      });
    if (roleId === 'chien-loup') this.dogWolfChoice.set(null);
    if (roleId === 'comedien') {
      this.comedianNightsPlayed.set(0);
      this.comedianCurrentNightRole.set(null);
      this.comedianBorrowed.update((borrowed) => {
        const { [holder]: _previousBorrow, ...remainingBorrowed } = borrowed;
        return remainingBorrowed;
      });
    }
  }

  // Nuit — signe du Juge et groupes du Sectaire
  setJesterSign(value: string): void {
    this.jesterSign.set(value);
  }

  setVillageGroup(name: string, group: 'A' | 'B'): void {
    this.villageGroups.update((groups) => ({ ...groups, [name]: group }));
  }

  // Vote — second scrutin demandé par le Juge Bègue
  startJudgeSecondVote(): void {
    if (!this.canRequestSecondVote()) return;
    this.history.advance(() => {
      this.secondVoteUsed.set(true);
      this.secondVoteInProgress.set(true);
      this.prepareVillageVote();
    });
  }

  // Votes — élection du capitaine
  openCaptainVote(): void {
    this.history.advance(() => {
      this.captainVotes.set({});
      this.captainBallots.set(0);
      this.captainVoteHistory.set([]);
      this.captainElectionRound.set(0);
      this.captainRunoffCandidates.set([]);
      this.captainElectionMessage.set('');
      this.phase.set('captain');
    });
  }

  recordCaptainVote(name: string): void {
    if (
      this.captainBallots() >= this.aliveNames().length ||
      !this.captainCandidates().includes(name)
    )
      return;
    this.captainVotes.update((votes) => ({ ...votes, [name]: (votes[name] ?? 0) + 1 }));
    this.captainBallots.update((count) => count + 1);
    this.captainVoteHistory.update((history) => [...history, name]);
  }

  undoCaptainVote(): void {
    const history = this.captainVoteHistory();
    const lastVote = history.at(-1);
    if (!lastVote) return;
    this.captainVotes.update((votes) => ({
      ...votes,
      [lastVote]: Math.max(0, (votes[lastVote] ?? 0) - 1),
    }));
    this.captainVoteHistory.set(history.slice(0, -1));
    this.captainBallots.update((count) => Math.max(0, count - 1));
  }

  finishCaptainElection(): void {
    if (this.captainBallots() !== this.aliveNames().length) return;
    this.history.advance(() => {
      const result = tallyCaptainElection(this.captainVotes(), this.captainElectionRound());
      if (result.outcome === 'winner') {
        this.captain.set(result.winner);
        this.captainElectionMessage.set(
          `${result.winner} est élu capitaine. Son vote comptera double.`,
        );
        this.phase.set('morning');
        return;
      }
      if (result.outcome === 'runoff') {
        this.captainRunoffCandidates.set(result.leaders);
        this.captainElectionRound.set(1);
        this.captainVotes.set({});
        this.captainBallots.set(0);
        this.captainVoteHistory.set([]);
        this.captainElectionMessage.set(
          `Égalité entre ${result.leaders.join(' et ')}. Organise un nouveau vote entre eux.`,
        );
        return;
      }
      this.captainElectionMessage.set(
        'Le vote reste à égalité : aucun capitaine n’est élu pour le moment.',
      );
      this.phase.set('morning');
    });
  }

  // Votes — scrutin du village, départage et succession du capitaine
  goToVillageVote(): void {
    this.history.advance(() => this.prepareVillageVote());
  }

  private prepareVillageVote(): void {
    this.villageVotes.set({});
    this.villageBallots.set(0);
    this.villageVoterIndex.set(0);
    this.villageVoteHistory.set([]);
    this.villageRunoff.set(false);
    this.villageRunoffCandidates.set([]);
    this.phase.set('vote');
  }

  recordVillageVote(target: string): void {
    if (this.phase() !== 'vote') return;
    const voter = this.currentVoter();
    if (!voter || !this.villageCandidates().includes(target)) return;
    const weight = voter === this.captain() ? 2 : 1;
    this.villageVotes.update((votes) => ({ ...votes, [target]: (votes[target] ?? 0) + weight }));
    this.villageBallots.update((count) => count + 1);
    this.villageVoterIndex.update((index) => index + 1);
    this.villageVoteHistory.update((history) => [...history, { target, voter, weight }]);
  }

  undoVillageVote(): void {
    const history = this.villageVoteHistory();
    const lastVote = history.at(-1);
    if (!lastVote) return;
    this.villageVotes.update((votes) => ({
      ...votes,
      [lastVote.target]: Math.max(0, (votes[lastVote.target] ?? 0) - lastVote.weight),
    }));
    this.villageVoteHistory.set(history.slice(0, -1));
    this.villageBallots.update((count) => Math.max(0, count - 1));
    this.villageVoterIndex.update((index) => Math.max(0, index - 1));
  }

  finishVillageVote(): void {
    if (
      this.phase() !== 'vote' ||
      this.villageBallots() !== this.aliveNames().length
    )
      return;
    this.history.advance(() => {
      const captain = this.captain();
      const result = tallyVillageVote(
        this.villageVotes(),
        !!captain && this.aliveNames().includes(captain),
        this.villageRunoff(),
      );
      if (result.outcome === 'winner') {
        this.eliminations.eliminatePlayer(result.winner);
        return;
      }
      this.tiedCandidates.set(result.leaders);
      if (result.outcome === 'captain-tiebreak') {
        this.phase.set('captain-tiebreak');
        return;
      }
      if (result.outcome === 'runoff') {
        this.villageRunoff.set(true);
        this.villageRunoffCandidates.set(result.leaders);
        this.villageVotes.set({});
        this.villageBallots.set(0);
        this.villageVoterIndex.set(0);
        this.villageVoteHistory.set([]);
        return;
      }
      this.eliminations.completeVillageVote();
      this.eliminatedPlayerName.set(null);
      this.resultMessage.set('Le vote reste à égalité. Personne n’est éliminé.');
      this.phase.set('result');
    });
  }

  resolveCaptainTie(name: string): void {
    if (this.phase() !== 'captain-tiebreak') return;
    if (this.tiedCandidates().includes(name)) {
      this.history.advance(() => this.eliminations.eliminatePlayer(name));
    }
  }

  // Nuit — remise à zéro des choix de la manche
  beginNextNight(): void {
    this.history.advance(() => {
      this.nightNumber.update((number) => number + 1);
      this.calledIds.set([]);
      this.nightVictim.set(null);
      this.wolvesPassed.set(false);
      this.wolfVictims.set([]);
      this.savedVictim.set(false);
      this.poisonedPlayer.set(null);
      this.captainVotes.set({});
      this.captainBallots.set(0);
      this.captainVoteHistory.set([]);
      this.captainElectionRound.set(0);
      this.captainRunoffCandidates.set([]);
      this.captainElectionMessage.set('');
      this.villageVotes.set({});
      this.villageBallots.set(0);
      this.villageVoterIndex.set(0);
      this.villageVoteHistory.set([]);
      this.villageRunoff.set(false);
      this.villageRunoffCandidates.set([]);
      this.tiedCandidates.set([]);
      this.eliminatedPlayerName.set(null);
      this.resultMessage.set('');
      this.successionMessage.set('');
      this.successionReturnsToMorning.set(false);
      this.infoMessage.set('');
      this.nightActionMessage.set('');
      this.foxFoundWolf.set(null);
      this.victimInfected.set(false);
      this.comedianCurrentNightRole.set(null);
      this.phase.set('sleep');
    });
  }

  nameOf(role: Role): string {
    return (
      this.assignments().find(
        (player) =>
          (this.infectedPowerRoles()[player.name] ?? this.roleFor(player.name)).id === role.id,
      )?.name ?? 'Joueur'
    );
  }

  actorForCall(call: NightCall): string {
    if (call.id === 'comedien-pouvoir')
      return (
        this.assignments().find(
          (player) =>
            this.aliveNames().includes(player.name) && this.roleFor(player.name).id === 'comedien',
        )?.name ?? 'Comédien'
      );
    return this.nameOf(call.role);
  }

  // Fenêtres — liste des rôles pour le Maître du Jeu
  openRoleRoster(): void {
    this.history.advance(() => this.roleRosterOpen.set(true));
  }
}
