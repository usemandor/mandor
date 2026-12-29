import { chooseEnvironment, openItem, send } from '../doors.mjs';

/** The path parameters of a request. */
export const requestParams = {
    name: 'request-params',
    kind: 'docs',
    app: 'sync',
    data: 'shop.request.mandor.yaml',
    workspace: 'Shop',
    size: [1120, 700],
    values: { ms: ['12 ms'] },
    async steps({ page, say }) {
        await chooseEnvironment(page, 'Local');
        await openItem(page, 'Get order');
        await send(page, say);
    },
};
