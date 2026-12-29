import { around } from '../doors.mjs';

/** Where a document of another tool comes in. */
export const appsImport = {
    name: 'apps-import',
    kind: 'docs',
    app: 'sync',
    data: 'shop.request.mandor.yaml',
    workspace: 'Shop',
    size: [1120, 700],
    async steps({ page, say }) {
        const header = page.getByRole('button', { exact: true, name: say('import:title') });

        await page.getByRole('treeitem', { exact: true, name: 'Orders' }).waitFor();
        await header.click();
        await page.getByRole('dialog').waitFor();
    },
    frame: ({ page }) => around(page.getByRole('dialog')),
};
