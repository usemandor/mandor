import { openConnection, openItem, openTab } from '../doors.mjs';

/** The JSON Schema a payload is checked against. */
export const realtimeSchema = {
    name: 'realtime-schema',
    kind: 'docs',
    app: 'async',
    data: 'shop.realtime.mandor.yaml',
    workspace: 'Shop',
    size: [1120, 700],
    async steps({ page, say }) {
        await openConnection(page, 'Ticket feed');
        await openItem(page, 'Subscribe to a ticket', 'Tickets');
        await openTab(page, say('connections:schemaPane'));
    },
    frame: () => ({ x: 268, y: 148, width: 418, height: 296 }),
};
