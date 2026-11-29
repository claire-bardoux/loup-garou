import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';

import { ROLES } from '../../data/roles';
import { RoleCard } from '../../shared/components/role-card/role-card';
import { SearchBar } from '../../shared/components/search-bar/search-bar';
import { FilterButtons } from '../../shared/components/filter-buttons/filter-buttons';
import { GameSession } from '../game-setup/game-session';

type Filter = 'tous' | 'village' | 'loup' | 'solitaire' | 'ambigu' | 'autres';

@Component({
  selector: 'app-role-library',
  imports: [RoleCard, SearchBar, FilterButtons, RouterLink],
  templateUrl: './role-library.html',
  styleUrl: './role-library.scss',
})
export class RoleLibrary {

  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  readonly session = inject(GameSession);
  readonly cameFromGameSetup = this.route.snapshot.queryParamMap.get('from') === 'game-setup';

  roles = ROLES;

  search = signal('');

  selectedFilter = signal<Filter>('tous');
  readonly selectedRoles = signal(
    this.cameFromGameSetup && this.session.isManualComposition()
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
    const next = Math.max(0, current + adjustment);
    this.selectedRoles.update((roles) => {
      const updated = { ...roles };
      if (next === 0) delete updated[roleId];
      else updated[roleId] = next;
      return updated;
    });
  }

  saveComposition(): void {
    if (!this.cameFromGameSetup || this.remainingRoles() !== 0) return;
    const roles = Object.entries(this.selectedRoles()).flatMap(([id, count]) => {
      const role = this.roles.find((item) => item.id === id);
      return role ? Array.from({ length: count }, () => role) : [];
    });
    this.session.chooseManualComposition(roles);
    void this.router.navigate(['/role-summary']);
  }
}
