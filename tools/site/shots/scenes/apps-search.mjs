import { openSection } from '../doors.mjs';

/** The search of the sidebar, with where each result was found. */
export const appsSearch = {
    name: 'apps-search',
    kind: 'docs',
    app: 'sync',
    data: 'shop.request.mandor.yaml',
    workspace: 'Shop',
    size: [1120, 700],
    async steps({ page, say }) {
        await openSection(page, say('docs:heading'));
        await page.getByRole('searchbox', { name: say('collections:searchLabel') }).click();
        await page.keyboard.type('order');
        await page.getByText('Delete order').first().waitFor();
    },
    frame: () => ({ x: 0, y: 42, width: 270, height: 420 }),
};
