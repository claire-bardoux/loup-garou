import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { describe, expect, it, vi } from 'vitest';
import { ROLES } from '../../data/roles';
import { GameSession } from '../game-setup/game-session';
import { RoleSummary } from './role-summary';

describe('RoleSummary', () => {
  it('résume chaque équipe sans assimiler les rôles ambigus ou solitaires au village', async () => {
    await TestBed.configureTestingModule({ imports: [RoleSummary], providers: [provideRouter([])] }).compileComponents();
    const session = TestBed.inject(GameSession);
    session.setDraft(5, [
      ROLES.find((role) => role.id === 'voyante')!,
      ROLES.find((role) => role.id === 'loup-garou')!,
      ROLES.find((role) => role.id === 'ange')!,
      ROLES.find((role) => role.id === 'chien-loup')!,
      ROLES.find((role) => role.id === 'simple-villageois')!,
    ]);
    const fixture = TestBed.createComponent(RoleSummary);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.team-village .team-totals').textContent).toContain('2 joueurs');
    expect(fixture.nativeElement.querySelector('.team-loup .team-totals').textContent).toContain('1 joueur');
    expect(fixture.nativeElement.querySelector('.team-solitaire .team-totals').textContent).toContain('1 joueur');
    expect(fixture.nativeElement.querySelector('.team-ambigu .team-totals').textContent).toContain('1 joueur');
  });

  it('attribue une carte une seule fois et enregistre le nom nettoyé', async () => {
    await TestBed.configureTestingModule({ imports: [RoleSummary], providers: [provideRouter([])] }).compileComponents();
    const session = TestBed.inject(GameSession);
    session.setDraft(5, [ROLES.find((role) => role.id === 'voyante')!, ...Array(4).fill(ROLES[0])]);
    const fixture = TestBed.createComponent(RoleSummary);
    const summary = fixture.componentInstance;
    summary.continue();
    summary.chooseCard(0);
    summary.playerName.set('  Alice  ');
    summary.revealRole();
    fixture.detectChanges();
    expect(session.playerAssignments()[0]).toEqual({ name: 'Alice', role: session.roles()[0], cardIndex: 0 });
    expect(summary.cards()).toHaveLength(4);
    expect(summary.selectedCard()).toBeNull();
    expect(summary.revealedAssignment()?.name).toBe('Alice');
  });

  it('attend la fermeture de la dernière révélation avant d’afficher la fin de distribution', async () => {
    await TestBed.configureTestingModule({ imports: [RoleSummary], providers: [provideRouter([])] }).compileComponents();
    const session = TestBed.inject(GameSession);
    session.setDraft(2, [
      ROLES.find((role) => role.id === 'voyante')!,
      ROLES.find((role) => role.id === 'simple-villageois')!,
    ]);
    const fixture = TestBed.createComponent(RoleSummary);
    const summary = fixture.componentInstance;
    summary.continue();

    for (const name of ['Alice', 'Bob']) {
      summary.chooseCard(summary.cards()[0].index);
      summary.playerName.set(name);
      summary.revealRole();
      fixture.detectChanges();
      if (name === 'Alice') {
        summary.closeReveal();
        fixture.detectChanges();
      }
    }

    expect(summary.distributionComplete()).toBe(true);
    expect(fixture.nativeElement.querySelector('#role-reveal-title')?.textContent).toContain('Bob, tu es');
    expect(fixture.nativeElement.querySelector('#completion-title')).toBeNull();

    summary.closeReveal();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#completion-title')?.textContent).toContain('La partie va commencer');
  });

  it('restaure le paquet, une attribution précédente et la saisie du joueur suivant', () => {
    TestBed.configureTestingModule({ imports: [RoleSummary], providers: [provideRouter([])] });
    const session = TestBed.inject(GameSession);
    const villagers = ROLES.find(({ id }) => id === 'simple-villageois')!;
    const wolf = ROLES.find(({ id }) => id === 'loup-garou')!;
    session.setDraft(5, [villagers, villagers, wolf, villagers, villagers]);

    const fixture = TestBed.createComponent(RoleSummary);
    const summary = fixture.componentInstance;
    summary.continue();
    const deck = session.roles();
    summary.chooseCard(3);
    summary.setPlayerName('Alice');
    summary.revealRole();
    summary.closeReveal();
    summary.chooseCard(1);
    summary.setPlayerName('Bo');
    fixture.destroy();
    session.setDraft(13, []);

    const restored = TestBed.createComponent(RoleSummary).componentInstance;
    expect(restored.distributionStarted()).toBe(true);
    expect(restored.nextPlayerNumber()).toBe(2);
    expect(session.roles()).toEqual(deck);
    expect(restored.assignments()).toEqual([{ name: 'Alice', role: deck[3], cardIndex: 3 }]);
    expect(restored.revealedAssignment()).toBeNull();
    expect(restored.selectedCard()).toBe(1);
    expect(restored.playerName()).toBe('Bo');

    restored.setPlayerName('Bob');
    restored.revealRole();
    expect(restored.revealedAssignment()).toEqual({ name: 'Bob', role: deck[1], cardIndex: 1 });
    expect(restored.cards().map(({ index }) => index)).toEqual([0, 2, 4]);
  });

  it('mélange les équipes au lancement de la distribution sans perdre de cartes', async () => {
    await TestBed.configureTestingModule({ imports: [RoleSummary], providers: [provideRouter([])] }).compileComponents();
    const session = TestBed.inject(GameSession);
    const roles = [
      ...Array(4).fill(ROLES.find((role) => role.id === 'simple-villageois')!),
      ...Array(2).fill(ROLES.find((role) => role.id === 'loup-garou')!),
      ROLES.find((role) => role.id === 'ange')!,
      ROLES.find((role) => role.id === 'chien-loup')!,
    ];
    session.setDraft(8, roles);
    const summary = TestBed.createComponent(RoleSummary).componentInstance;

    summary.continue();

    expect(session.roles()).toHaveLength(roles.length);
    expect(session.roles().every((role, index) => index === 0 || role.team !== session.roles()[index - 1].team)).toBe(true);
  });

  it('ignore les indices invalides et ne révèle pas un nom vide', async () => {
    await TestBed.configureTestingModule({ imports: [RoleSummary], providers: [provideRouter([])] }).compileComponents();
    const session = TestBed.inject(GameSession);
    session.setDraft(5, [ROLES[0]]);
    const summary = TestBed.createComponent(RoleSummary).componentInstance;
    summary.chooseCard(5);
    summary.playerName.set('   ');
    summary.revealRole();
    expect(session.playerAssignments()).toEqual([]);
    expect(summary.revealedAssignment()).toBeNull();
  });

  it('redirige vers le paramétrage si aucune composition ne se trouve en session', async () => {
    await TestBed.configureTestingModule({ imports: [RoleSummary], providers: [provideRouter([])] }).compileComponents();
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    const fixture = TestBed.createComponent(RoleSummary);
    await fixture.whenStable();
    expect(navigate).toHaveBeenCalledWith(['/game-setup']);
  });
});
