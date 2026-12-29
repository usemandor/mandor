import { around, chooseEnvironment, unfold } from '../doors.mjs';

/** A collection on its way out, as an OpenAPI document. */
export const appsExport = {
    name: 'apps-export',
    kind: 'docs',
    app: 'sync',
    data: 'shop.request.mandor.yaml',
    workspace: 'Shop',
    size: [1120, 700],
    async steps({ page, say }) {
        await chooseEnvironment(page, 'Local');
        await unfold(page, 'Orders');
        const orders = page.getByRole('treeitem', { exact: true, name: 'Orders' });

        await orders.hover();
        await orders
            .getByRole('button', { name: say('collections:rowOptions') })
            .first()
            .click();
        await page.getByRole('menuitem', { exact: true, name: say('export:collection') }).click();
        await page.getByRole('dialog').getByText('Delete order').waitFor();
    },
    frame: ({ page }) => around(page.getByRole('dialog')),
};
