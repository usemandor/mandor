import { chooseEnvironment, openItem, openTab, send } from '../doors.mjs';

/** A script that checks the response, and what it found. */
export const requestTests = {
    name: 'request-tests',
    kind: 'docs',
    app: 'sync',
    data: 'shop.request.mandor.yaml',
    workspace: 'Shop',
    size: [1120, 700],
    values: { ms: ['16 ms'] },
    async steps({ page, say }) {
        await chooseEnvironment(page, 'Local');
        await openItem(page, 'Create order');
        await openTab(page, say('requests:scripts'));
        await openTab(page, say('requests:scriptEventResponse'));
        await page
            .getByRole('button', { exact: true, name: say('collections:scriptApprove') })
            .click();
        await send(page, say);
        await openTab(page, say('requests:scriptTests'));
    },
};
