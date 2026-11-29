import { Location } from '@angular/common';
import { BackButton } from '../../shared/back-button';
import { Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';

import { ROLES } from '../../data/roles';
import { RoleCard } from '../../shared/components/role-card/role-card';
import { SearchBar } from '../../shared/components/search-bar/search-bar';
import { FilterButtons } from '../../shared/components/filter-buttons/filter-buttons';
import type { CompositionStyle } from '../game-setup/composition-engine';
import { GameSession } from '../game-setup/game-session';

type Filter = 'tous' | 'village' | 'loup' | 'solitaire' | 'ambigu' | 'autres';

interface ManualCompositionDraft {
  playerCount: number;
  style: CompositionStyle;
  counts: Record<string, number>;
}

@Component({
  selector: 'app-role-library',
  imports: [RoleCard, SearchBar, FilterButtons, BackButton],
  templateUrl: './role-library.html',
  styleUrl: './role-library.scss',
})
export class RoleLibrary {

  private readonly router = inject(Router);
  private readonly location = inject(Location);
  readonly session = inject(GameSession);

  roles = ROLES;

  search = signal('');

  selectedFilter = signal<Filter>('tous');
  readonly selectedRoles = signal(
    this.session.isManualComposition()
      ? this.session.roles().reduce<Record<string, number>>((counts, role) => {
          counts[role.id] = (counts[role.id] ?? 0) + 1;
          return counts;
        }, {})
      : {},
  );
  readonly selectedRoleCount = computed(() => Object.values(this.selectedRoles()).reduce((sum, count) => sum + count, 0));
  readonly remainingRoles = computed(() => this.session.playerCount() - this.selectedRoleCount());

  filters: { label: string; value: Filter }[] = [
    { label: 'Tous', value: 'tous' },
    { label: 'Loups', value: 'loup' },
    { label: 'Village', value: 'village' },
    { label: 'Solitaires', value: 'solitaire' },
    { label: 'Ambigus', value: 'ambigu' },
    { label: 'Autres', value: 'autres' }
  ];

  filteredRoles = computed(() => {

    const search = this.search().toLowerCase();

    const filter = this.selectedFilter();

    return this.roles.filter(role => {

      const matchesSearch =
        role.name.toLowerCase().includes(search);

      const matchesFilter =
        filter === 'tous' ||
        role.team === filter;

      return matchesSearch && matchesFilter;

    });

  });

  constructor() {
    const draft = this.router.currentNavigation()?.extras.state?.['grimoireManualDraft'] as
      | ManualCompositionDraft
      | undefined;
    if (draft) {
      if (this.session.roles().length === 0) {
        this.session.playerCount.set(draft.playerCount);
        this.session.compositionStyle.set(draft.style);
      }
      if (draft.playerCount === this.session.playerCount()) this.selectedRoles.set(draft.counts);
    }
    this.saveDraft();
  }

  onSearchChange(value: string): void {
    this.search.set(value);
  }

  selectFilter(filter: string): void {
    this.selectedFilter.set(filter as Filter);
  }

  roleCount(roleId: string): number {
    return this.selectedRoles()[roleId] ?? 0;
  }

  roleCardCount(roleId: string): number {
    if (roleId === 'deux-soeurs') return 2;
    if (roleId === 'trois-freres') return 3;
    return 1;
  }

  adjustRole(roleId: string, delta: number): void {
    const current = this.roleCount(roleId);
    const cards = this.roleCardCount(roleId);
    const adjustment = delta * cards;
    if (adjustment > 0 && this.remainingRoles() < adjustment) return;
    if (adjustment < 0 && current < -adjustment) return;
    const next = current + adjustment;
    const counts = { ...this.selectedRoles() };
    if (next === 0) delete counts[roleId];
    else counts[roleId] = next;
    this.selectedRoles.set(counts);
    this.saveDraft();
  }

  saveComposition(): void {
    if (this.remainingRoles() !== 0) return;
    const roles = Object.entries(this.selectedRoles()).flatMap(([id, count]) => {
      const role = this.roles.find((item) => item.id === id);
      return role ? Array.from({ length: count }, () => role) : [];
    });
    this.session.chooseManualComposition(roles);
    void this.router.navigate(['/role-summary']);
  }

  private saveDraft(): void {
    const draft: ManualCompositionDraft = {
      playerCount: this.session.playerCount(),
      style: this.session.compositionStyle(),
      counts: this.selectedRoles(),
    };
    this.location.replaceState(this.location.path(true), '', {
      ...(this.location.getState() as object | null),
      grimoireManualDraft: draft,
    });
  }
}
