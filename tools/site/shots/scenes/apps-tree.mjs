import { chooseEnvironment, openItem, openSection, unfold } from '../doors.mjs';

/** The sidebar with the menu of a collection open. */
export const appsTree = {
    name: 'apps-tree',
    kind: 'docs',
    app: 'sync',
    data: 'shop.request.mandor.yaml',
    workspace: 'Shop',
    size: [1120, 700],
    async steps({ page, say }) {
        await chooseEnvironment(page, 'Local');
        await openSection(page, say('docs:heading'));
        await unfold(page, 'Orders');
        await unfold(page, 'Admin');
        await openItem(page, 'Create order');
        const orders = page.getByRole('treeitem', { exact: true, name: 'Orders' });

        await orders.hover();
        await orders
            .getByRole('button', { name: say('collections:rowOptions') })
            .first()
            .click();
        await page.getByRole('menu').waitFor();
    },
    frame: () => ({ x: 0, y: 42, width: 560, height: 517 }),
};
