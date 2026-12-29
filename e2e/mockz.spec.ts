import { expect, Page, test } from '@playwright/test';

const FREEZE = '*, *::before, *::after { animation: none !important; transition: none !important; caret-color: transparent !important; }';

async function freeze(page: Page) {
  await page.addStyleTag({ content: FREEZE });
}

async function createSpaceProject(page: Page, name: string) {
  await page.goto('/');
  await page.getByRole('button', { name: /Nouveau projet/ }).first().click();
  await page.getByPlaceholder('Ex. Stand Salon').fill(name);
  await page.getByRole('button', { name: /Créer et ouvrir/ }).click();
  await expect(page).toHaveURL(/app=space/);
}

test.describe('Mockz — parcours et régression visuelle', () => {
  test('tableau de bord : thème sombre, thème clair et statistiques d’usage', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Mes projets' })).toBeVisible();
    await freeze(page);
    await expect(page).toHaveScreenshot('tableau-de-bord-sombre.png');

    await page.getByRole('button', { name: 'Passer en thème clair' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await expect(page).toHaveScreenshot('tableau-de-bord-clair.png');

    await page.getByRole('button', { name: 'Passer en thème sombre' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

    await page.getByRole('button', { name: 'Statistiques d’usage' }).click();
    await expect(page.getByRole('dialog', { name: 'Statistiques d’usage' })).toBeVisible();
    await expect(page.getByText('Ouvertures du studio Espace')).toBeVisible();
    await page.getByRole('button', { name: 'Fermer' }).first().click();
  });

  test('espace : ajout d’un fauteuil, échange des couleurs et mode économie', async ({ page }) => {
    await createSpaceProject(page, 'E2E Espace');
    await page.getByRole('button', { name: /Étape 3 sur 4, Aménager/ }).click();
    if ((await page.getByRole('searchbox').count()) === 0) {
      await page.getByRole('button', { name: /Ajouter un élément/ }).click();
    }
    await page.getByRole('searchbox').fill('fauteuil');
    await page.locator('.mz-lib-tile', { hasText: 'Fauteuil' }).first().click();
    await page.waitForTimeout(600);

    await page.getByText('Couleurs', { exact: true }).click();
    const colorInputs = page.locator('input[type="color"]');
    await expect(colorInputs).toHaveCount(2);
    await colorInputs.nth(0).fill('#1e3a8a');
    await page.waitForTimeout(400);

    const readFurniture = () =>
      page.evaluate(() => {
        const key = Object.keys(localStorage).find((k) => k.startsWith('mockz_space_spc-'));
        if (!key) return null;
        const project = JSON.parse(localStorage.getItem(key) || '{}');
        return project.furniture?.[0] ?? null;
      });

    await expect.poll(async () => (await readFurniture())?.color).toBe('#1e3a8a');
    const before = await readFurniture();
    await page.getByRole('button', { name: 'Échanger la couleur principale et la secondaire' }).click();
    await expect.poll(async () => (await readFurniture())?.color).toBe(before.accent);
    const after = await readFurniture();
    expect(after.accent).toBe('#1e3a8a');

    const eco = page.getByRole('button', { name: 'Mode économie' });
    await eco.click();
    await expect(eco).toHaveAttribute('aria-pressed', 'true');
    expect(
      await page.evaluate(() => localStorage.getItem('mockz-space-quality'))
    ).toBe('eco');
  });

  test('partage : options du lien, variantes et journal', async ({ page }) => {
    await createSpaceProject(page, 'E2E Partage');
    await page.getByRole('button', { name: 'Partager', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Partager l’espace' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText('Accès, filigrane et notifications')).toBeVisible();
    await expect(dialog.getByText('Variantes A/B/C')).toBeVisible();
    await expect(dialog.getByText('Journal d’activité')).toBeVisible();
    await dialog.getByLabel('Filigrane').fill('CONFIDENTIEL E2E');
    await dialog.getByRole('button', { name: 'Enregistrer les options' }).click();
    await dialog.getByRole('button', { name: /Créer une variante/ }).click();
    await dialog.getByRole('button', { name: /Créer une variante/ }).click();
    await expect(dialog.getByText('Variante A').first()).toBeVisible();
    await expect(dialog.getByText('Variante B').first()).toBeVisible();
    await freeze(page);
    await expect(dialog).toHaveScreenshot('modale-partager.png');
  });
  test('offre : code d’activation pack, verrouillage et quota', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Offre et packs' }).click();
    const dialog = page.getByRole('dialog', { name: 'Offre et packs' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText('Offre gratuite')).toBeVisible();
    await dialog.getByLabel('Code d’activation').fill('MZ-FOOD-VKDT');
    await dialog.getByRole('button', { name: 'Activer' }).click();
    await expect(dialog.getByRole('status')).toContainText('Pack débloqué');
    await dialog.getByRole('button', { name: 'Fermer' }).last().click();

    await page.getByRole('button', { name: /Nouveau projet/ }).first().click();
    const form = page.locator('.mz-modal-card');
    await form.getByPlaceholder('Ex. Stand Salon').fill('E2E Pack');
    await form.getByRole('button', { name: /Créer et ouvrir/ }).click();
    await expect(page).toHaveURL(/app=space/);
    await page.getByRole('button', { name: /Étape 3 sur 4, Aménager/ }).click();
    if ((await page.getByRole('searchbox').count()) === 0) {
      await page.getByRole('button', { name: /Ajouter un élément/ }).click();
    }
    await page.getByRole('searchbox').fill('bar');
    // Le pack Restauration & bar est débloqué : le comptoir bar s'ajoute.
    await page.locator('.mz-lib-tile', { hasText: 'Comptoir bar' }).first().click();
    await page.waitForTimeout(500);
    // Un élément d'un autre pack reste verrouillé et affiche le badge Pack.
    if ((await page.getByRole('searchbox').count()) === 0) {
      await page.getByRole('button', { name: /Ajouter un élément/ }).click();
    }
    await page.getByRole('searchbox').fill('truss');
    await expect(page.locator('.mz-lib-tile.is-locked').first()).toContainText('Pack');
  });
});
