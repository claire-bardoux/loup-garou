import { Injectable, signal } from '@angular/core';
import { Role, RoleTeam } from '../../models /role.model';
import { createThiefReserve, type CompositionStyle } from './composition-engine';

type PlayerAssignment = { name: string; role: Role; cardIndex: number };

export interface GameSessionSnapshot {
  playerCount: number;
  compositionStyle: CompositionStyle;
  roles: Role[];
  reserveCards: Role[];
  compositionNotes: string[];
  compositionChosen: boolean;
  playerAssignments: PlayerAssignment[];
  distributionStarted: boolean;
  isManualComposition: boolean;
}

export function interleaveRolesByTeam(roles: Role[], random: () => number = Math.random): Role[] {
  const teams: RoleTeam[] = ['village', 'loup', 'ambigu', 'solitaire'];
  const remaining = new Map<RoleTeam, Role[]>();
  for (const team of teams) {
    remaining.set(team, shuffle(roles.filter((role) => role.team === team), random));
  }

  const ordered: Role[] = [];
  let previousTeam: RoleTeam | undefined;
  while (ordered.length < roles.length) {
    let candidates = teams.filter((team) => (remaining.get(team)?.length ?? 0) > 0 && team !== previousTeam);
    if (!candidates.length) candidates = teams.filter((team) => (remaining.get(team)?.length ?? 0) > 0);
    const largestGroup = Math.max(...candidates.map((team) => remaining.get(team)!.length));
    const largestTeams = candidates.filter((team) => remaining.get(team)!.length === largestGroup);
    const randomIndex = Math.min(largestTeams.length - 1, Math.floor(random() * largestTeams.length));
    const team = largestTeams[randomIndex];
    ordered.push(remaining.get(team)!.pop()!);
    previousTeam = team;
  }
  return ordered;
}

function shuffle<T>(items: T[], random: () => number): T[] {
  const shuffled = [...items];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.min(index, Math.floor(random() * (index + 1)));
    [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
  }
  return shuffled;
}

@Injectable({ providedIn: 'root' })
export class GameSession {
  readonly playerCount = signal(13);
  readonly compositionStyle = signal<CompositionStyle>('equilibree');
  readonly roles = signal<Role[]>([]);
  readonly reserveCards = signal<Role[]>([]);
  readonly compositionNotes = signal<string[]>([]);
  readonly compositionChosen = signal(false);
  readonly playerAssignments = signal<PlayerAssignment[]>([]);
  private readonly startedDistribution = signal(false);
  readonly distributionStarted = this.startedDistribution.asReadonly();
  private readonly manualComposition = signal(false);
  readonly isManualComposition = this.manualComposition.asReadonly();

  setDraft(
    playerCount: number,
    roles: Role[],
    reserveCards: Role[] = [],
    style: CompositionStyle = this.compositionStyle(),
    notes: string[] = this.compositionNotes(),
  ): void {
    this.playerCount.set(playerCount);
    this.compositionStyle.set(style);
    this.roles.set([...roles]);
    this.reserveCards.set([...reserveCards]);
    this.compositionNotes.set([...notes]);
    this.compositionChosen.set(false);
    this.playerAssignments.set([]);
    this.startedDistribution.set(false);
    this.manualComposition.set(false);
  }

  chooseManualComposition(roles: Role[]): void {
    if (this.distributionStarted() && this.isManualComposition() && this.hasSameRoles(roles)) return;
    const reserveCards = roles.some((role) => role.id === 'voleur') ? createThiefReserve() : [];
    this.setDraft(this.playerCount(), roles, reserveCards, this.compositionStyle(), []);
    this.manualComposition.set(true);
    this.chooseDraft();
  }

  private hasSameRoles(roles: Role[]): boolean {
    const current = this.roles().map(({ id }) => id).sort();
    const selected = roles.map(({ id }) => id).sort();
    return current.length === selected.length && current.every((id, index) => id === selected[index]);
  }

  chooseDraft(): void {
    this.compositionChosen.set(true);
  }

  startDistribution(): void {
    if (this.distributionStarted() || !this.roles().length) return;
    this.roles.set(interleaveRolesByTeam(this.roles()));
    this.playerAssignments.set([]);
    this.startedDistribution.set(true);
  }

  setPlayerAssignments(assignments: PlayerAssignment[]): void {
    this.playerAssignments.set([...assignments]);
  }

  snapshot(): GameSessionSnapshot {
    return {
      playerCount: this.playerCount(),
      compositionStyle: this.compositionStyle(),
      roles: this.roles(),
      reserveCards: this.reserveCards(),
      compositionNotes: this.compositionNotes(),
      compositionChosen: this.compositionChosen(),
      playerAssignments: this.playerAssignments(),
      distributionStarted: this.distributionStarted(),
      isManualComposition: this.isManualComposition(),
    };
  }

  restore(snapshot: GameSessionSnapshot): void {
    this.setDraft(
      snapshot.playerCount,
      snapshot.roles,
      snapshot.reserveCards,
      snapshot.compositionStyle,
      snapshot.compositionNotes,
    );
    this.compositionChosen.set(snapshot.compositionChosen);
    this.setPlayerAssignments(snapshot.playerAssignments);
    this.startedDistribution.set(snapshot.distributionStarted);
    this.manualComposition.set(snapshot.isManualComposition);
  }
}
