import { chooseEnvironment, openItem, openSection, openTab, send, unfold } from '../doors.mjs';

/** A document beside the request it speaks of. */
export const heroDocs = {
    name: 'docs',
    kind: 'site',
    app: 'sync',
    data: 'hero.request.mandor.yaml',
    workspace: 'Personal',
    size: [1280, 800],
    values: { ms: ['13 ms'] },
    async steps({ page, say }) {
        await chooseEnvironment(page, 'Local');
        await openSection(page, say('docs:heading'));
        await unfold(page, 'Orders');
        await page.getByRole('treeitem', { exact: true, name: 'Getting started' }).dblclick();
        await page.getByRole('treeitem', { exact: true, name: 'Orders API' }).dblclick();
        await page.getByRole('button', { exact: true, name: say('commands:splitRight') }).click();
        await page
            .getByRole('group', { exact: true, name: say('sync:noTabOpen') })
            .click({ position: { x: 8, y: 8 } });
        await openItem(page, 'Search orders');
        await openItem(page, 'Create order');
        await openTab(page, say('requests:body'));
        await send(page, say);
    },
};
