import { chooseEnvironment, openExample, openItem, openTab } from '../doors.mjs';

/** An example compared with what came back. */
export const requestExample = {
    name: 'request-example',
    kind: 'docs',
    app: 'sync',
    data: 'shop.request.mandor.yaml',
    workspace: 'Shop',
    size: [1120, 700],
    values: { ms: ['15 ms'] },
    async steps({ page, say }) {
        await chooseEnvironment(page, 'Local');
        await openItem(page, 'List orders');
        await openExample(page, 'List orders', '200 OK');
        await page.getByRole('button', { exact: true, name: say('requests:send') }).click();
        await openTab(page, say('requests:exampleDiff'));
        await page.locator('.monaco-diff-editor').waitFor();
    },
};
