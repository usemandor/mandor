import { chooseEnvironment, openItem } from '../doors.mjs';

/** The card of a variable under the pointer. */
export const appsVariable = {
    name: 'apps-variable',
    kind: 'docs',
    app: 'sync',
    data: 'shop.request.mandor.yaml',
    workspace: 'Shop',
    size: [1120, 700],
    async steps({ page }) {
        await chooseEnvironment(page, 'Local');
        await openItem(page, 'Create order');
    },
    async pointer({ page }) {
        const card = page.getByRole('dialog').or(page.getByRole('tooltip'));

        // The card of the picture before is still leaving: one that opens over it is lost with it.
        await card.waitFor({ state: 'hidden' });
        await page.getByText('{{baseUrl}}', { exact: true }).hover();
        await card.waitFor();
    },
    frame: () => ({ x: 268, y: 82, width: 560, height: 157 }),
};
