import { chooseEnvironment, openSection, unfold } from '../doors.mjs';

/** A doc of the workspace being read. */
export const appsDoc = {
    name: 'apps-doc',
    kind: 'docs',
    app: 'sync',
    data: 'shop.request.mandor.yaml',
    workspace: 'Shop',
    size: [1104, 620],
    async steps({ page, say }) {
        await chooseEnvironment(page, 'Local');
        await openSection(page, say('docs:heading'));
        await unfold(page, 'Orders');
        await unfold(page, 'Admin');
        await page.getByRole('treeitem', { name: /Orders API$/u }).dblclick();
        await page.getByRole('heading', { name: 'Errors' }).waitFor();
    },
};
