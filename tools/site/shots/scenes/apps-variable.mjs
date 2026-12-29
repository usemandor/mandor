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
        await page.getByText('{{baseUrl}}', { exact: true }).hover();
        await page.getByRole('dialog').or(page.getByRole('tooltip')).waitFor();
    },
    frame: () => ({ x: 268, y: 82, width: 560, height: 157 }),
};
