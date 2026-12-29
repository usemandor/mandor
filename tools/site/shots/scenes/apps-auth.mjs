import { chooseEnvironment, openItem, openSection, openTab, unfold } from '../doors.mjs';

/** A request that takes the auth of its collection. */
export const appsAuth = {
    name: 'apps-auth',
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
        await openItem(page, 'List orders');
        await openTab(page, say('requests:auth'));
    },
    frame: () => ({ x: 0, y: 42, width: 1104, height: 330 }),
};
