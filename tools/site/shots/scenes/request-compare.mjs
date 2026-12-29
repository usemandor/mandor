import { chooseEnvironment, openCommand, openExample, openItem, send } from '../doors.mjs';

/** Two sends of the history side by side. */
export const requestCompare = {
    name: 'request-compare',
    kind: 'docs',
    app: 'sync',
    data: 'shop.request.mandor.yaml',
    workspace: 'Shop',
    size: [1280, 900],
    values: { ms: ['19 ms', '11 ms'] },
    async steps({ page, say }) {
        await chooseEnvironment(page, 'Local');
        await openItem(page, 'List orders');
        await send(page, say);
        await openExample(page, 'List orders', '200 OK');
        await page.getByRole('button', { exact: true, name: say('requests:send') }).click();
        // An example keeps its saved answer on screen: the send shows as its differences.
        await page
            .getByRole('tab', { name: new RegExp(`^${say('requests:exampleDiff')}`, 'u') })
            .waitFor();
        await openCommand(page, say, say('commands:openHistory'));

        for (const sent of await page.getByRole('checkbox').all()) {
            await sent.click();
        }

        await page.getByRole('button', { exact: true, name: say('history:compare') }).click();
        await page.getByRole('heading', { level: 1, name: say('history:diffTitle') }).waitFor();
        await page.locator('.monaco-diff-editor .line-delete').first().waitFor();
    },
};
