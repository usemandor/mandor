import { expect, type Locator, type Page } from '@playwright/test';

function collectionTree(page: Page): Locator {
    return page.locator('[data-part="collection-tree"]');
}

/** Opens the named folders of the collections, outermost first; one that stands open stays so. */
export async function openFolders(page: Page, ...names: string[]): Promise<void> {
    for (const name of names) {
        const row = collectionTree(page).getByRole('treeitem', { exact: true, name });

        await expect(row).toHaveAttribute('aria-expanded', /^(true|false)$/);

        if ((await row.getAttribute('aria-expanded')) === 'false') {
            await row.click();
        }

        await expect(row).toHaveAttribute('aria-expanded', 'true');
    }
}

/** Opens every collection that stands closed, which is how one arrives from outside the window. */
export async function openCollections(page: Page): Promise<void> {
    const tree = collectionTree(page);
    const closed = tree.getByRole('treeitem', { expanded: false, level: 1 });

    await expect(tree.getByRole('treeitem', { level: 1 }).first()).toBeVisible();

    while ((await closed.count()) > 0) {
        await closed.first().click();
    }
}
