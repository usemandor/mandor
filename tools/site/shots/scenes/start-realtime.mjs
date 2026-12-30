import { chooseEnvironment, connect, openConnection, openItem, sendMessage } from '../doors.mjs';

/** A first WebSocket connection, connected with its environment. */
export const startRealtime = {
    name: 'start-realtime',
    kind: 'docs',
    app: 'async',
    data: 'shop.realtime.mandor.yaml',
    workspace: 'Shop',
    size: [1120, 700],
    async steps({ page, say }) {
        await chooseEnvironment(page, 'Local');
        await openConnection(page, 'Ticket feed');
        await openItem(page, 'Subscribe to a ticket', 'Tickets');
        await connect(page, say);
        await sendMessage(page, say, 2);
    },
};
