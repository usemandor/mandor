import { chooseEnvironment, openItem, openTab, send } from '../doors.mjs';

/** A token asked for with client credentials, and the request that uses it. */
export const requestAuth = {
    name: 'request-auth',
    kind: 'docs',
    app: 'sync',
    data: 'shop.request.mandor.yaml',
    workspace: 'Shop',
    size: [1120, 700],
    values: { ms: ['21 ms'] },
    async steps({ page, say }) {
        await chooseEnvironment(page, 'Local');
        await openItem(page, 'Read profile');
        await openTab(page, say('requests:auth'));
        await page.getByRole('button', { exact: true, name: say('auth:getToken') }).click();
        await send(page, say);
    },
};
