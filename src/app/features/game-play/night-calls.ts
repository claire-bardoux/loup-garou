import type { Role } from '../../models /role.model';

type NightAction =
  | 'mentor'
  | 'cupidon'
  | 'seer'
  | 'wolves'
  | 'infect'
  | 'witch'
  | 'fox'
  | 'dog-wolf'
  | 'thief'
  | 'comedian'
  | 'judge'
  | 'recognize'
  | 'white-wolf'
  | 'grand-wolf'
  | 'sectarian';
export interface NightCall {
  id: string;
  label: string;
  role: Role;
  prompt: string;
  targets: number;
  action: NightAction;
  firstNightOnly?: boolean;
}

// Ces lecteurs conservent les dépendances conditionnelles du signal calculé.
interface NightCallState {
  basicWolf: Role;
  assignments(): readonly { name: string; role: Role }[];
  roleFor(name: string): Role;
  infectedPowerRoles(): Readonly<Record<string, Role>>;
  isWolfAligned(name: string): boolean;
  aliveNames(): readonly string[];
  deadNames(): readonly string[];
  infectedDeathsTonight(): readonly string[];
  nightNumber(): number;
  servanteFirstNightRole(): string | null;
  comedianNightsPlayed(): number;
  reserveCards(): readonly Role[];
  comedianRolesUsed(): readonly string[];
  comedianCurrentNightRole(): Role | null;
  calledIds(): readonly string[];
  foxPowerLost(): boolean;
  nightVictim(): string | null;
  wolvesPassed(): boolean;
  wolfVictims(): readonly string[];
  savedVictim(): boolean;
  infectionUsed(): boolean;
  witchHealUsed(): boolean;
  witchPoisonUsed(): boolean;
}

export function prepareNightCalls(state: NightCallState): NightCall[] {
  const players = state.assignments();
  const nightNumber = state.nightNumber();
  const openingNight = nightNumber === 1;
  const powerRoleFor = (name: string) => state.infectedPowerRoles()[name] ?? state.roleFor(name);
  const actor = (id: string) =>
    players.find(
      (player) =>
        powerRoleFor(player.name).id === id &&
        state.aliveNames().includes(player.name) &&
        !state.infectedDeathsTonight().includes(player.name),
    );
  const calls: NightCall[] = [];
  const add = (
    id: string,
    action: NightAction,
    prompt: string,
    targets = 0,
    firstNightOnly = false,
  ) => {
    const player = actor(id);
    if (player)
      calls.push({
        id,
        label: powerRoleFor(player.name).name,
        role: powerRoleFor(player.name),
        prompt,
        targets,
        action,
        ...(firstNightOnly ? { firstNightOnly: true } : {}),
      });
  };
  const resetRole = state.servanteFirstNightRole();
  if (openingNight || resetRole === 'voleur')
    add(
      'voleur',
      'thief',
      'Le Voleur regarde les cartes de réserve et choisit son nouveau personnage.',
      0,
      true,
    );
  if (openingNight || resetRole === 'enfant-sauvage')
    add(
      'enfant-sauvage',
      'mentor',
      'Demande à l’Enfant Sauvage de choisir un mentor. Il changera de camp si cette personne meurt.',
      1,
      true,
    );
  if (openingNight || resetRole === 'chien-loup')
    add(
      'chien-loup',
      'dog-wolf',
      'Le Chien-Loup choisit secrètement le camp qu’il rejoindra pour la partie.',
      0,
      true,
    );
  if (openingNight || resetRole === 'cupidon')
    add(
      'cupidon',
      'cupidon',
      'Demande à Cupidon de désigner deux amoureux. Après l’avoir rendormi, réveille-les pour qu’ils se reconnaissent.',
      2,
      true,
    );
  if (openingNight || resetRole === 'juge-begue')
    add(
      'juge-begue',
      'judge',
      'Le Juge Bègue choisit un signe secret pour demander un second vote une fois dans la partie.',
      0,
      true,
    );
  if (openingNight || resetRole === 'abominable-sectaire')
    add(
      'abominable-sectaire',
      'sectarian',
      'Le Maître du Jeu répartit les joueurs entre deux groupes secrets, puis choisit le groupe de l’Abominable Sectaire.',
      0,
      true,
    );
  if (openingNight || resetRole === 'deux-soeurs')
    add(
      'deux-soeurs',
      'recognize',
      'Réveille les Deux Sœurs pour qu’elles se reconnaissent.',
      0,
      true,
    );
  if (openingNight || resetRole === 'trois-freres')
    add(
      'trois-freres',
      'recognize',
      'Réveille les Trois Frères pour qu’elles se reconnaissent.',
      0,
      true,
    );
  if (
    state.comedianNightsPlayed() < 3 &&
    availableComedianCards(state.reserveCards(), state.comedianRolesUsed(), nightNumber).length > 0
  ) {
    add(
      'comedien',
      'comedian',
      'Le Comédien choisit un rôle de réserve inutilisé et emprunte son pouvoir pour cette nuit.',
    );
  }
  const infectionAvailable = state.nightVictim() && !state.savedVictim() && !state.infectionUsed();
  const wolvesHaveActed = state.nightVictim() || state.wolvesPassed();
  const borrowed = state.comedianCurrentNightRole();
  const comedian = players.find(
    (player) =>
      state.aliveNames().includes(player.name) && state.roleFor(player.name).id === 'comedien',
  );
  if (
    borrowed &&
    comedian &&
    state.calledIds().includes('comedien') &&
    !state.calledIds().includes('comedien-pouvoir')
  ) {
    const action = borrowedAction(borrowed.id);
    if (
      canUseBorrowedPower(action, nightNumber) &&
      ((action !== 'witch' && action !== 'grand-wolf') || wolvesHaveActed) &&
      (action !== 'infect' || infectionAvailable)
    ) {
      calls.push({
        id: 'comedien-pouvoir',
        label: `Comédien · ${borrowed.name}`,
        role: borrowed,
        prompt: `Le Comédien utilise maintenant le pouvoir de ${borrowed.name}.`,
        targets:
          action === 'seer' ||
          action === 'fox' ||
          action === 'white-wolf' ||
          action === 'grand-wolf'
            ? 1
            : 0,
        action,
      });
    }
  }
  add(
    'voyante',
    'seer',
    'Demande à la Voyante de désigner un joueur dont elle veut connaître le rôle.',
    1,
  );
  if (!state.foxPowerLost())
    add(
      'renard',
      'fox',
      'Le Renard peut désigner le joueur central d’un groupe de trois joueurs voisins. Les joueurs éliminés ne sont pas comptés.',
      1,
    );
  const hasLivingWolf = players.some(
    (player) =>
      state.aliveNames().includes(player.name) &&
      !state.infectedDeathsTonight().includes(player.name) &&
      state.isWolfAligned(player.name),
  );
  if (hasLivingWolf) {
    const littleGirlAlive = players.some(
      (player) =>
        state.aliveNames().includes(player.name) &&
        state.roleFor(player.name).id === 'petite-fille',
    );
    const observation = littleGirlAlive ? ' La Petite Fille peut tenter de les observer.' : '';
    calls.push({
      id: 'loups',
      label: 'Les loups',
      role: state.basicWolf,
      prompt: `Réveille les loups. Ils choisissent ensemble un joueur à éliminer.${observation}`,
      targets: 1,
      action: 'wolves',
    });
  }
  if (nightNumber % 2 === 0)
    add(
      'loup-garou-blanc',
      'white-wolf',
      'Le Loup-Garou Blanc peut éliminer le joueur vivant de son choix cette nuit.',
      1,
    );
  if (infectionAvailable)
    add(
      'infect-pere-des-loups',
      'infect',
      'Le Père des Loups peut infecter la victime des loups au lieu de la laisser mourir.',
    );
  if (
    wolvesHaveActed &&
    actor('grand-mechant-loup') &&
    !players.some(
      ({ name, role }) =>
        (state.deadNames().includes(name) || state.infectedDeathsTonight().includes(name)) &&
        (state.isWolfAligned(name) || role.id === 'enfant-sauvage' || role.id === 'chien-loup'),
    ) &&
    state.aliveNames().some(
      (name) =>
        name !== state.nightVictim() &&
        !state.wolfVictims().includes(name) &&
        !state.infectedDeathsTonight().includes(name) &&
        !state.isWolfAligned(name),
    )
  ) {
    add(
      'grand-mechant-loup',
      'grand-wolf',
      'Le Grand Méchant Loup désigne une autre victime parmi les villageois.',
      1,
    );
  }
  if (!state.witchHealUsed() || !state.witchPoisonUsed())
    add(
      'sorciere',
      'witch',
      'Présente à la Sorcière la victime des loups. Chaque potion ne peut être utilisée qu’une fois.',
    );
  return calls;
}

export function availableComedianCards(
  cards: readonly Role[],
  usedRoles: readonly string[],
  nightNumber: number,
): Role[] {
  return cards.filter(
    ({ id }) =>
      !usedRoles.includes(id) &&
      canUseBorrowedPower(borrowedAction(id), nightNumber),
  );
}

function canUseBorrowedPower(action: NightAction | null, nightNumber: number): action is NightAction {
  return action !== null && (action !== 'white-wolf' || nightNumber % 2 === 0);
}

function borrowedAction(roleId: string): NightAction | null {
  const actions: Record<string, NightAction> = {
    voyante: 'seer',
    renard: 'fox',
    sorciere: 'witch',
    'loup-garou-blanc': 'white-wolf',
    'grand-mechant-loup': 'grand-wolf',
    'infect-pere-des-loups': 'infect',
  };
  return actions[roleId] ?? null;
}
