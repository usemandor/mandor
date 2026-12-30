import { chooseEnvironment, openItem, openSection, openTab, send, unfold } from '../doors.mjs';

const REQUESTS = [
    'List orders',
    'Create order',
    'Get order',
    'Update status',
    'Cancel order',
    'Search orders',
];

/** The window of Request as the landing page shows it: a collection and the components open, and an order made. */
async function makeAnOrder({ page, say }) {
    await chooseEnvironment(page, 'Local');
    await openSection(page, say('models:componentsHeading'));
    await unfold(page, 'Orders');

    for (const request of REQUESTS) {
        await openItem(page, request);
    }

    await openItem(page, 'Create order');
    await openTab(page, say('requests:body'));
    await send(page, say);
}

export const heroRequest = {
    name: 'request',
    kind: 'site',
    app: 'sync',
    data: 'hero.request.mandor.yaml',
    workspace: 'Personal',
    size: [1280, 800],
    values: { ms: ['12 ms'] },
    steps: makeAnOrder,
};
