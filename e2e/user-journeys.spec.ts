import { expect, test } from '@playwright/test';

test('ancienne adresse de la bibliothèque, recherche et filtre dans la composition manuelle', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /grimoire/i }).first()).toBeVisible();
  await page.goto('/role-library');
  await expect(page).toHaveURL('/');
  await expect(page.getByRole('link', { name: 'Ouvrir la bibliothèque des rôles' })).toHaveCount(0);
  await page.getByRole('link', { name: 'Créer une partie' }).click();
  await page.getByRole('link', { name: 'Créer ma composition' }).click();
  await expect(page).toHaveURL('/game-setup/composition');
  await expect(page.getByText('Voyante', { exact: true }).first()).toBeVisible();
  const search = page.getByRole('searchbox', { name: 'Rechercher un rôle' });
  await search.fill('voyante');
  await expect(page.getByText('Simple villageois', { exact: true })).toHaveCount(0);
  await search.fill('');
  await page.getByRole('button', { name: 'Loups' }).click();
  await expect(page.getByText('Loup-Garou', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('Voyante', { exact: true })).toHaveCount(0);
});

test('configuration, résumé et distribution des rôles', async ({ page }) => {
  await page.goto('/game-setup');
  await expect(page.getByRole('heading', { name: 'Paramétrage' })).toBeVisible();
  await page.getByRole('button', { name: 'Ajouter un joueur' }).click();
  await expect(page.locator('output')).toHaveText('14');
  await page.getByLabel('Niveau de jeu').selectOption('decouverte');
  await page.getByRole('link', { name: /Choisir cette composition/ }).click();
  await expect(page).toHaveURL(/role-summary/);
  await expect(page.getByText('14 joueurs')).toBeVisible();
  await page.getByRole('button', { name: 'Suivant' }).click();
  await expect(page.getByRole('heading', { name: 'Joueur n°1, choisis ta carte !' })).toBeVisible();
  await page.getByRole('button', { name: 'Choisir une carte, numéro 1', exact: true }).click();
  await page.getByLabel('Nom du joueur').fill('Camille');
  await page.getByRole('button', { name: 'Découvrir le rôle' }).click();
  await expect(page.getByRole('heading', { name: 'Camille, tu es' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Passer au joueur suivant' })).toBeVisible();
  await page.getByRole('button', { name: 'Passer au joueur suivant' }).click();

  for (let playerNumber = 2; playerNumber <= 14; playerNumber += 1) {
    await expect(page.getByRole('heading', { name: `Joueur n°${playerNumber}, choisis ta carte !` })).toBeVisible();
    await page.getByRole('button', { name: /Choisir une carte, numéro/ }).first().click();
    await page.getByLabel('Nom du joueur').fill(`Joueur ${playerNumber}`);
    await page.getByRole('button', { name: 'Découvrir le rôle' }).click();

    if (playerNumber < 14) {
      await page.getByRole('button', { name: 'Passer au joueur suivant' }).click();
    } else {
      await expect(page.getByRole('heading', { name: 'Joueur 14, tu es' })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'La partie va commencer' })).toHaveCount(0);
      await page.getByRole('button', { name: 'Terminer' }).click();
      await expect(page.getByRole('heading', { name: 'La partie va commencer' })).toBeVisible();
    }
  }

  await page.setViewportSize({ width: 768, height: 1024 });
  await page.getByRole('button', { name: 'Démarrer la partie' }).click();
  await expect(page).toHaveURL(/game-play/);
  await page.getByRole('button', { name: 'Commencer la nuit n°1' }).click();
  await expect(page.getByRole('heading', { name: 'Nuit n°1' })).toBeVisible();
  await expect(page.locator('app-header')).toBeHidden();
  await expect(page.locator('app-game-play')).toHaveCSS('width', '768px');
  await expect(page.locator('app-game-play')).toHaveCSS('background-color', 'rgb(16, 13, 11)');

  await page.setViewportSize({ width: 375, height: 812 });
  await expect(page.locator('.play-screen')).toHaveCSS('width', '375px');
  await expect(page.locator('app-header')).toBeHidden();

  await expect(page.getByRole('link', { name: 'Ouvrir la bibliothèque des rôles' })).toHaveCount(0);
  const back = page.getByRole('button', { name: 'Retour à l’écran précédent' });
  await back.click();
  await expect(page.getByRole('button', { name: 'Commencer la nuit n°1' })).toBeVisible();
  await expect(page).toHaveURL('/game-play');
  await back.click();
  await expect(page).toHaveURL('/role-summary');
});

test('la distribution reprend la saisie et la révélation après actualisation', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/game-setup');
  await page.getByRole('link', { name: 'Choisir cette composition' }).click();
  await page.getByRole('button', { name: 'Suivant' }).click();
  const chosenCard = page.getByRole('button', { name: 'Choisir une carte, numéro 2', exact: true });
  await chosenCard.click();
  const name = page.getByLabel('Nom du joueur');
  await name.fill('Cami');

  await page.reload();
  await expect(page).toHaveURL('/role-summary');
  await expect(page.getByRole('dialog', { name: 'Nouveau joueur' })).toBeVisible();
  await expect(name).toHaveValue('Cami');
  await name.fill('Camille');
  await page.getByRole('button', { name: 'Découvrir le rôle' }).click();
  const reveal = page.getByRole('dialog', { name: 'Camille, tu es' });
  const role = await reveal.getByRole('heading', { level: 3 }).innerText();

  await page.reload();
  await expect(reveal.getByRole('heading', { level: 3 })).toHaveText(role);
  await page.getByRole('button', { name: 'Passer au joueur suivant' }).click();

  await page.reload();
  await expect(reveal).toHaveCount(0);
  await expect(chosenCard).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Joueur n°2, choisis ta carte !' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Choisir une carte, numéro/ })).toHaveCount(12);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});

test('le résumé reprend la distribution après un retour au paramétrage', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/game-setup');
  for (let player = 13; player > 5; player -= 1) {
    await page.getByRole('button', { name: 'Retirer un joueur' }).click();
  }
  await page.getByLabel('Niveau de jeu').selectOption('decouverte');
  await page.getByRole('link', { name: 'Choisir cette composition' }).click();
  await page.getByRole('button', { name: 'Suivant' }).click();
  await page.getByRole('button', { name: 'Choisir une carte, numéro 2', exact: true }).click();
  await page.getByLabel('Nom du joueur').fill('Camille');
  await page.getByRole('button', { name: 'Découvrir le rôle' }).click();
  const reveal = page.getByRole('dialog', { name: 'Camille, tu es' });
  const camilleRole = await reveal.getByRole('heading', { level: 3 }).innerText();
  await page.getByRole('button', { name: 'Passer au joueur suivant' }).click();

  const cards = page.getByRole('button', { name: /Choisir une carte, numéro/ });
  await expect(cards).toHaveCount(4);
  const remainingLabels = await cards.evaluateAll((buttons) =>
    buttons.map((button) => button.getAttribute('aria-label')),
  );
  const back = page.getByRole('button', { name: 'Retour à l’écran précédent' });
  const nextPlayer = page.getByRole('heading', { name: 'Joueur n°2, choisis ta carte !' });

  await back.click();
  await expect(page).toHaveURL('/game-setup');
  await page.goForward();
  await expect(nextPlayer).toBeVisible();
  await back.click();
  await page.getByRole('link', { name: 'Continuer avec cette composition' }).click();
  await expect(nextPlayer).toBeVisible();
  await expect(cards).toHaveCount(4);
  expect(await cards.evaluateAll((buttons) => buttons.map((button) => button.getAttribute('aria-label'))))
    .toEqual(remainingLabels);

  for (let player = 2; player <= 5; player += 1) {
    await cards.first().click();
    await page.getByLabel('Nom du joueur').fill(`Joueur ${player}`);
    await page.getByRole('button', { name: 'Découvrir le rôle' }).click();
    await page.getByRole('button', { name: player < 5 ? 'Passer au joueur suivant' : 'Terminer' }).click();
  }
  await page.getByRole('button', { name: 'Voir la liste des rôles par joueur' }).click();
  const roster = page.getByRole('dialog', { name: 'Rôles par joueur' });
  const camille = roster.getByRole('listitem').filter({ has: page.getByText('Camille', { exact: true }) });
  await expect(camille.getByText(camilleRole, { exact: true })).toBeVisible();
});

test('une composition manuelle de 16 joueurs affiche toutes les cartes après Suivant', async ({ page }) => {
  await page.goto('/game-setup');
  for (let player = 13; player < 16; player += 1) {
    await page.getByRole('button', { name: 'Ajouter un joueur' }).click();
  }
  await page.getByRole('link', { name: 'Créer ma composition' }).click();

  await page.getByRole('button', { name: 'Village', exact: true }).click();
  for (let role = 0; role < 13; role += 1) {
    await page.getByRole('button', { name: 'Ajouter un Simple Villageois' }).click();
  }
  await page.getByRole('button', { name: 'Loups', exact: true }).click();
  for (let role = 0; role < 3; role += 1) {
    await page.getByRole('button', { name: 'Ajouter un Loup-Garou' }).click();
  }
  await page.getByRole('button', { name: 'Valider la composition' }).click();

  await expect(page).toHaveURL(/role-summary/);
  await page.getByRole('button', { name: 'Retour à l’écran précédent' }).click();
  await expect(page).toHaveURL('/game-setup/composition');
  await expect(page.getByLabel('13 carte(s) de Simple Villageois')).toHaveText('13');
  await expect(page.getByLabel('3 carte(s) de Loup-Garou')).toHaveText('3');
  await expect(page.getByText('Composition complète')).toBeVisible();
  await page.getByRole('button', { name: 'Valider la composition' }).click();
  await expect(page).toHaveURL('/role-summary');

  await page.locator('.summary-screen').evaluate((element) => {
    element.scrollTop = element.scrollHeight;
  });
  await page.getByRole('button', { name: 'Suivant' }).click();

  await expect(page.getByRole('heading', { name: 'Joueur n°1, choisis ta carte !' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Choisir une carte, numéro/ })).toHaveCount(16);
  const firstCard = page.getByRole('button', { name: 'Choisir une carte, numéro 1', exact: true });
  await expect(firstCard).toBeInViewport();
  await firstCard.click();
  await expect(page.getByRole('dialog', { name: 'Nouveau joueur' })).toBeVisible();
});

test('la composition manuelle reprend les quantités et le nombre de joueurs après actualisation', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/game-setup');
  for (let players = 13; players > 5; players -= 1) {
    await page.getByRole('button', { name: 'Retirer un joueur' }).click();
  }
  await page.getByRole('link', { name: 'Créer ma composition' }).click();
  const addVillager = page.getByRole('button', { name: 'Ajouter un Simple villageois', exact: true });
  await addVillager.click();
  await addVillager.click();

  await page.reload();
  await expect(page.getByLabel('2 carte(s) de Simple villageois')).toHaveText('2');
  await expect(page.getByText('2 / 5 rôles', { exact: true })).toBeVisible();
  await expect(page.getByText('Encore 3 à choisir')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Valider la composition' })).toBeDisabled();

  await page.getByRole('button', { name: 'Ajouter 2 cartes Les Deux Sœurs' }).click();
  await page.getByRole('button', { name: 'Retirer un Simple villageois', exact: true }).click();
  await page.reload();
  await expect(page.getByLabel('1 carte(s) de Simple villageois')).toHaveText('1');
  await expect(page.getByLabel('2 carte(s) de Les Deux Sœurs')).toHaveText('2');
  await expect(page.getByText('3 / 5 rôles', { exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);

  await addVillager.click();
  await page.getByRole('button', { name: 'Ajouter un Loup-Garou', exact: true }).click();
  await page.getByRole('button', { name: 'Valider la composition' }).click();
  await expect(page).toHaveURL('/role-summary');
  await expect(page.getByRole('article', { name: 'Simple villageois, 2 joueurs' })).toBeVisible();
});

test('le MJ retrouve le choix du Voleur depuis l’accueil après avoir fermé l’onglet', async ({ page, context }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/game-setup');
  for (let player = 13; player > 5; player -= 1) {
    await page.getByRole('button', { name: 'Retirer un joueur' }).click();
  }
  await page.getByRole('link', { name: 'Créer ma composition' }).click();
  await page.getByRole('button', { name: 'Ajouter un Voleur', exact: true }).click();
  await page.getByRole('button', { name: 'Ajouter un Loup-Garou', exact: true }).click();
  for (let card = 0; card < 3; card += 1) {
    await page.getByRole('button', { name: 'Ajouter un Simple villageois', exact: true }).click();
  }
  await page.getByRole('button', { name: 'Valider la composition' }).click();
  await page.getByRole('button', { name: 'Suivant' }).click();

  const cards = page.getByRole('button', { name: /Choisir une carte, numéro/ });
  await expect(cards).toHaveCount(5);
  for (let player = 1; player <= 5; player += 1) {
    await cards.first().click();
    await page.getByLabel('Nom du joueur').fill(`Joueur ${player}`);
    await page.getByRole('button', { name: 'Découvrir le rôle' }).click();
    await page.getByRole('button', { name: player < 5 ? 'Passer au joueur suivant' : 'Terminer' }).click();
  }

  await page.getByRole('button', { name: 'Démarrer la partie' }).click();
  await page.getByRole('button', { name: 'Commencer la nuit n°1' }).click();
  await page.getByRole('button', { name: /Voleur/ }).click();
  const call = page.getByRole('dialog', { name: 'Voleur est appelé' });
  const reserve = call.locator('.reserve-role-list').getByRole('button');
  await expect(reserve).toHaveText(['Simple villageois', 'Simple villageois']);
  const thiefName = await call.locator('.actor-name').innerText();
  await reserve.first().click();
  await page.reload();
  await expect(call).toBeVisible();
  await expect(call.locator('.actor-name')).toHaveText(thiefName);
  await expect(reserve.first()).toHaveClass('selected');
  await call.getByRole('button', { name: 'Choisir ce rôle' }).click();
  await expect(call).toBeHidden();

  await page.getByRole('button', { name: 'Voir tous les rôles' }).click();
  const roster = page.getByRole('dialog', { name: 'Rôles de la partie' });
  const thief = roster.getByRole('article').filter({ has: page.getByText(thiefName, { exact: true }) });
  await page.reload();
  await expect(thief.getByText('Simple villageois', { exact: true })).toBeVisible();

  await page.goBack();
  await expect(roster).toBeHidden();
  await expect(page.getByRole('button', { name: /Voleur/ })).toHaveCount(0);
  await page.goBack();
  await expect(call).toBeVisible();
  await expect(call.getByRole('button', { name: 'Choisir ce rôle' })).toBeEnabled();

  await page.close();
  const reopened = await context.newPage();
  await reopened.setViewportSize({ width: 375, height: 812 });
  await reopened.goto('/');
  const resume = reopened.getByRole('link', { name: 'Reprendre la partie' });
  await expect(resume).toBeVisible();
  expect(await reopened.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  await reopened.getByRole('link', { name: 'Créer une partie' }).click();
  await expect(reopened).toHaveURL('/game-setup');
  await reopened.goBack();
  await expect(resume).toBeVisible();
  await resume.click();
  await expect(reopened).toHaveURL('/game-play');
  const restoredCall = reopened.getByRole('dialog', { name: 'Voleur est appelé' });
  await expect(restoredCall.locator('.actor-name')).toHaveText(thiefName);
  await expect(restoredCall.getByRole('button', { name: 'Choisir ce rôle' })).toBeEnabled();

  await restoredCall.getByRole('button', { name: 'Retour à l’étape précédente' }).click();
  await expect(restoredCall).toBeHidden();
  await expect(reopened.getByRole('button', { name: /Voleur/ })).toBeEnabled();
  await reopened.goForward();
  await expect(restoredCall).toBeVisible();
  await restoredCall.getByRole('button', { name: 'Choisir ce rôle' }).click();
  await expect(restoredCall).toBeHidden();
});

test('la première nuit et le premier vote peuvent éliminer des joueurs', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/game-setup');
  for (let player = 13; player > 8; player -= 1) {
    await page.getByRole('button', { name: 'Retirer un joueur' }).click();
  }
  await page.getByRole('link', { name: 'Créer ma composition' }).click();
  const roles = ['Loup-Garou', 'Grand Méchant Loup', 'Sorcière', ...Array(5).fill('Simple villageois')];
  for (const role of roles) {
    await page.getByRole('button', { name: `Ajouter un ${role}`, exact: true }).click();
  }
  await page.getByRole('button', { name: 'Valider la composition' }).click();
  await page.getByRole('button', { name: 'Suivant' }).click();
  const villagers: string[] = [];
  for (let player = 1; player <= roles.length; player += 1) {
    const name = `Joueur ${player}`;
    await page.getByRole('button', { name: /Choisir une carte, numéro/ }).first().click();
    await page.getByLabel('Nom du joueur').fill(name);
    await page.getByRole('button', { name: 'Découvrir le rôle' }).click();
    const role = await page.getByRole('dialog', { name: `${name}, tu es` })
      .getByRole('heading', { level: 3 }).innerText();
    if (role === 'Simple villageois') villagers.push(name);
    await page.getByRole('button', { name: player < roles.length ? 'Passer au joueur suivant' : 'Terminer' }).click();
  }

  await page.getByRole('button', { name: 'Démarrer la partie' }).click();
  await page.getByRole('button', { name: 'Commencer la nuit n°1' }).click();
  const wolvesButton = page.getByRole('button', { name: /Les loups/ });
  const wolves = page.getByRole('dialog', { name: 'Les loups se réveillent' });
  const firstTarget = villagers[0];
  const grandTarget = villagers[1];
  const villageTarget = villagers[2];
  await wolvesButton.click();
  await expect(wolves.getByRole('button', { name: 'Passer au rôle suivant' })).toBeDisabled();
  await wolves.getByRole('button', { name: firstTarget, exact: true }).click();
  await wolves.getByRole('button', { name: 'Passer au rôle suivant' }).click();

  await page.getByRole('button', { name: /Grand Méchant Loup/ }).click();
  const grandWolf = page.getByRole('dialog', { name: 'Grand Méchant Loup est appelé' });
  await expect(grandWolf.getByRole('button', { name: firstTarget, exact: true })).toHaveCount(0);
  await grandWolf.getByRole('button', { name: grandTarget, exact: true }).click();
  await grandWolf.getByRole('button', { name: 'Passer au rôle suivant' }).click();

  await page.getByRole('button', { name: /Sorcière/ }).click();
  const witch = page.getByRole('dialog', { name: 'Sorcière est appelé' });
  await witch.getByRole('button', { name: `Sauver ${firstTarget}` }).click();
  await witch.getByRole('button', { name: 'Terminer sans autre potion' }).click();
  const wake = page.getByRole('button', { name: 'Le village se réveille' });
  await wake.click();
  await expect(page.getByText(`${grandTarget} n’est pas revenu.`)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);

  await page.getByRole('button', { name: 'Élire un capitaine' }).click();
  const candidate = page.getByRole('button', { name: new RegExp(`^${firstTarget}\\s`) });
  await candidate.click();
  await candidate.click();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Élection du capitaine' })).toBeVisible();
  await expect(page.getByText('Bulletins saisis : 2 / 7')).toBeVisible();
  await expect(candidate).toHaveText(/2 voix/);
  for (let ballot = 2; ballot < 7; ballot += 1) await candidate.click();
  await page.getByRole('button', { name: 'Dépouiller le vote' }).click();
  await expect(page.getByText(`${firstTarget} est élu capitaine.`, { exact: false })).toBeVisible();

  await page.getByRole('button', { name: 'Retour à l’écran précédent' }).click();
  await expect(page.getByText('Bulletins saisis : 7 / 7')).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Jour n°1' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Élire un capitaine' })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Nuit n°1' })).toBeVisible();
  await expect(wolvesButton).toBeDisabled();
  await expect(wake).toBeEnabled();
  await page.goForward();
  await expect(page.getByRole('heading', { name: 'Jour n°1' })).toBeVisible();
  await page.goForward();
  await expect(page.getByText('Bulletins saisis : 7 / 7')).toBeVisible();
  await page.goForward();
  await expect(page.getByText(`${firstTarget} est élu capitaine.`, { exact: false })).toBeVisible();

  await page.getByRole('button', { name: 'Passer au vote du village' }).click();
  await expect(page.getByRole('heading', { name: 'Vote du village' })).toBeVisible();
  await expect(page.getByRole('button', { name: new RegExp(`^${grandTarget}\\s`) })).toHaveCount(0);
  const target = page.getByRole('button', { name: new RegExp(`^${villageTarget}\\s`) });
  for (let ballot = 0; ballot < 7; ballot += 1) await target.click();
  await page.getByRole('button', { name: 'Dépouiller le vote' }).click();
  await expect(page.getByRole('heading', { name: 'Résultat du vote' })).toBeVisible();
  await expect(page.getByText(`${villageTarget} a été éliminé.`)).toBeVisible();
  await expect(page.getByText('6 joueurs encore en vie.')).toBeVisible();

  await page.getByRole('button', { name: 'Commencer la nuit n°2' }).click();
  await page.getByRole('button', { name: 'Commencer la nuit n°2' }).click();
  await expect(page.getByRole('button', { name: /Sorcière/ })).toBeVisible();
  await wolvesButton.click();
  await expect(wolves.getByRole('button', { name: /Joueur \d/ })).toHaveCount(4);
  await wolves.getByRole('button', { name: 'Retour à l’étape précédente' }).click();
  await expect(wolves).toBeHidden();
  await expect(page.getByRole('heading', { name: 'Nuit n°2' })).toBeVisible();
  await expect(page).toHaveURL('/game-play');
});

test('le paramétrage occupe tout l’écran sur iPad mini', async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  await page.goto('/game-setup');

  const setup = page.locator('app-game-setup');
  await expect(setup).toHaveCSS('width', '768px');
  await expect(setup).toHaveCSS('height', '1024px');
  await expect(setup).toHaveCSS('background-image', /background\.png/);
  await expect(setup.locator('.setup-screen')).toHaveCSS('background-image', 'none');
  await expect(page.locator('app-header')).toBeHidden();

  await page.getByRole('button', { name: 'Retour à l’écran précédent' }).click();
  await expect(page).toHaveURL('/');
});

test('la page reste dans la largeur sur mobile', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  for (const route of ['/', '/game-setup', '/game-setup/composition', '/game-play']) {
    await page.goto(route);
    const dimensions = await page.evaluate(() => ({
      viewport: document.documentElement.clientWidth,
      content: document.documentElement.scrollWidth,
    }));
    expect(dimensions.content, `débordement horizontal sur ${route}`).toBeLessThanOrEqual(dimensions.viewport);
    if (route === '/') {
      const title = await page.getByRole('heading', { name: 'Le Grimoire' }).boundingBox();
      const button = await page.getByRole('link', { name: 'Créer une partie' }).boundingBox();
      expect(title).not.toBeNull();
      expect(button).not.toBeNull();
      expect(title!.height).toBeLessThanOrEqual(110);
      expect(button!.height).toBeLessThanOrEqual(64);
      expect(button!.y - (title!.y + title!.height)).toBeGreaterThanOrEqual(40);
      await expect(page.getByRole('link', { name: 'Reprendre la partie' })).toHaveCount(0);
    }
  }
});

test('les boutons de retour suivent les écrans visités', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Créer une partie' }).click();
  await page.getByRole('link', { name: 'Créer ma composition' }).click();
  await page.locator('app-role-card').first().click();
  await expect(page).toHaveURL(/\/roles\//);

  const back = page.getByRole('button', { name: 'Retour à l’écran précédent' });
  await back.click();
  await expect(page).toHaveURL('/game-setup/composition');
  await back.click();
  await expect(page).toHaveURL('/game-setup');
  await back.click();
  await expect(page).toHaveURL('/');
  await page.goForward();
  await expect(page).toHaveURL('/game-setup');
});
