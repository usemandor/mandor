import { chooseEnvironment, openItem, send } from '../doors.mjs';

/** A response with its status, time and size above the body. */
export const requestResponse = {
    name: 'request-response',
    kind: 'docs',
    app: 'sync',
    data: 'shop.request.mandor.yaml',
    workspace: 'Shop',
    size: [1120, 700],
    values: { ms: ['19 ms'] },
    async steps({ page, say }) {
        await chooseEnvironment(page, 'Local');
        await openItem(page, 'List orders');
        await send(page, say);
    },
};
