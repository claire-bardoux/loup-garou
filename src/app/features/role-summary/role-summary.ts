import { Location } from '@angular/common';
import { BackButton } from '../../shared/back-button';
import { Component, computed, DOCUMENT, ElementRef, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Role, RoleTeam } from '../../models /role.model';
import { GameSave } from '../game-play/game-save';
import { GameSession, type GameSessionSnapshot } from '../game-setup/game-session';

const DISTRIBUTION_SAVE_KEY = 'grimoire.distribution.v1';

interface DistributionSnapshot {
  entry: string;
  session: GameSessionSnapshot;
  selectedCard: number | null;
  playerName: string;
  revealedCard: number | null;
  showPlayerRoles: boolean;
}

interface TeamSection {
  key: RoleTeam;
  label: string;
}

@Component({
  selector: 'app-role-summary',
  standalone: true,
  imports: [BackButton],
  templateUrl: './role-summary.html',
  styleUrl: './role-summary.css',
})
export class RoleSummary {
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  private readonly window = inject(DOCUMENT).defaultView;
  private readonly session = inject(GameSession);
  private readonly entry: string;
  readonly hasSavedGame = inject(GameSave).canResume;
  readonly playerCount = this.session.playerCount;
  readonly distributionStarted = this.session.distributionStarted;
  readonly showPlayerRoles = signal(false);
  readonly selectedCard = signal<number | null>(null);
  readonly playerName = signal('');
  readonly revealedAssignment = signal<{ name: string; role: Role; cardIndex: number } | null>(null);
  readonly assignments = this.session.playerAssignments;
  readonly cards = computed(() => this.session.roles().map((role, index) => ({ role, index }))
    .filter(({ index }) => !this.assignments().some((assignment) => assignment.cardIndex === index)));
  readonly nextPlayerNumber = computed(() => this.assignments().length + 1);
  readonly distributionComplete = computed(() => this.assignments().length >= this.playerCount());
  readonly teams: TeamSection[] = [
    { key: 'village', label: 'Village' },
    { key: 'loup', label: 'Loups' },
    { key: 'ambigu', label: 'Ambigus' },
    { key: 'solitaire', label: 'Solitaires' },
  ];
  readonly sections = computed(() => this.teams
    .map((team) => {
      const counts = new Map<string, { role: Role; count: number }>();
      for (const role of this.session.roles().filter((item) => item.team === team.key)) {
        const entry = counts.get(role.id);
        if (entry) entry.count += 1;
        else counts.set(role.id, { role, count: 1 });
      }
      const roleCounts = [...counts.values()];
      return {
        ...team,
        roleCounts,
        uniqueRoles: roleCounts.length,
        players: roleCounts.reduce((total, entry) => total + entry.count, 0),
      };
    })
    .filter((team) => team.players > 0));

  constructor() {
    const state = this.location.getState() as { grimoireDistribution?: string } | null;
    this.entry = state?.grimoireDistribution ?? Math.random().toString(36);
    if (!this.session.roles().length) this.restoreDistribution();
    if (!this.session.roles().length) {
      void this.router.navigate(['/game-setup']);
      return;
    }

    this.location.replaceState(this.location.path(true), '', {
      ...state,
      grimoireDistribution: this.entry,
    });
    this.saveDistribution();
  }

  continue(): void {
    this.session.startDistribution();
    this.saveDistribution();
    const screen = this.host.nativeElement.querySelector('.summary-screen') as HTMLElement | null;
    if (screen && typeof screen.scrollTo === 'function') screen.scrollTo({ top: 0 });
  }

  chooseCard(index: number): void {
    if (this.distributionComplete() || this.selectedCard() !== null) return;
    if (!this.cards().some((card) => card.index === index)) return;
    this.selectedCard.set(index);
    this.playerName.set('');
    this.saveDistribution();
  }

  setPlayerName(name: string): void {
    this.playerName.set(name);
    this.saveDistribution();
  }

  revealRole(): void {
    const index = this.selectedCard();
    const name = this.playerName().trim();
    if (index === null || !name) return;
    const role = this.session.roles()[index];
    if (!role) return;
    const assignment = { name, role, cardIndex: index };
    const updated = [...this.assignments(), assignment];
    this.session.setPlayerAssignments(updated);
    this.selectedCard.set(null);
    this.revealedAssignment.set(assignment);
    this.saveDistribution();
  }

  closeReveal(): void {
    this.revealedAssignment.set(null);
    this.saveDistribution();
  }

  openPlayerRoles(): void {
    this.showPlayerRoles.set(true);
    this.saveDistribution();
  }

  closePlayerRoles(): void {
    this.showPlayerRoles.set(false);
    this.saveDistribution();
  }

  startGame(): void {
    void this.router.navigate(['/game-play']);
  }

  private saveDistribution(): void {
    const snapshot: DistributionSnapshot = {
      entry: this.entry,
      session: this.session.snapshot(),
      selectedCard: this.selectedCard(),
      playerName: this.selectedCard() === null ? '' : this.playerName(),
      revealedCard: this.revealedAssignment()?.cardIndex ?? null,
      showPlayerRoles: this.showPlayerRoles(),
    };
    try {
      this.window?.sessionStorage.setItem(DISTRIBUTION_SAVE_KEY, JSON.stringify(snapshot));
    } catch {
      // La distribution reste utilisable si le navigateur bloque le stockage.
    }
  }

  private restoreDistribution(): void {
    let snapshot: DistributionSnapshot | null;
    try {
      const stored = this.window?.sessionStorage.getItem(DISTRIBUTION_SAVE_KEY);
      snapshot = stored ? JSON.parse(stored) as DistributionSnapshot : null;
    } catch {
      return;
    }
    if (
      snapshot?.entry !== this.entry ||
      !Array.isArray(snapshot.session?.roles) ||
      snapshot.session.roles.length === 0 ||
      !Array.isArray(snapshot.session.reserveCards) ||
      !Array.isArray(snapshot.session.compositionNotes) ||
      !Array.isArray(snapshot.session.playerAssignments)
    ) return;

    this.session.restore(snapshot.session);
    this.selectedCard.set(snapshot.selectedCard);
    this.playerName.set(snapshot.playerName);
    this.revealedAssignment.set(
      this.assignments().find(({ cardIndex }) => cardIndex === snapshot.revealedCard) ?? null,
    );
    this.showPlayerRoles.set(snapshot.showPlayerRoles);
  }
}
