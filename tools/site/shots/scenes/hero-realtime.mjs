import {
    connect,
    openConnection,
    openItem,
    openSection,
    sendMessage,
    writeEditor,
} from '../doors.mjs';

/** What happened to the orders before the message the picture ends on. */
const EARLIER = [
    { id: 'o_8811', status: 'packed' },
    { id: 'o_8813', status: 'created' },
    { id: 'o_8812', status: 'shipped' },
];

const PAID = {
    id: 'o_8812',
    status: 'paid',
    paidAt: '2026-12-18T15:04:05Z',
    amount: { total: 18.5, currency: 'PEN' },
};

/** The window of Realtime as the landing page shows it: a connection with an order moving. */
export const heroRealtime = {
    name: 'realtime',
    kind: 'site',
    app: 'async',
    data: 'hero.realtime.mandor.yaml',
    workspace: 'Personal',
    size: [1280, 800],
    values: { ms: ['1 ms', '0 ms', '0 ms', '1 ms'] },
    async steps({ page, say }) {
        await openConnection(page, 'Orders live');
        await openItem(page, 'Update order');
        await openSection(page, say('docs:heading'));
        await connect(page, say);

        for (const [at, order] of EARLIER.entries()) {
            await writeEditor(page, JSON.stringify(order));
            await sendMessage(page, say, 3 + at * 2);
        }

        await writeEditor(page, JSON.stringify(PAID));
        await sendMessage(page, say, 3 + EARLIER.length * 2);
        await page.getByRole('button', { exact: true, name: say('editor:format') }).click();
    },
};
