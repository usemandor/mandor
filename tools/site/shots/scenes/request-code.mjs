import { chooseEnvironment, openItem, typeSecret } from '../doors.mjs';

/** The request as code to copy. */
export const requestCode = {
    name: 'request-code',
    kind: 'docs',
    app: 'sync',
    data: 'shop.request.mandor.yaml',
    workspace: 'Shop',
    size: [1120, 700],
    async steps({ page, say, sandbox }) {
        await chooseEnvironment(page, 'Local');
        await typeSecret({ page, say, sandbox }, 'demo-token');
        await openItem(page, 'Create order');
        await page.getByRole('button', { exact: true, name: say('requests:code') }).click();
        await page.getByRole('dialog').waitFor();
    },
};
