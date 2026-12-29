import {
    chooseEnvironment,
    connect,
    openConnection,
    openItem,
    sendMessage,
    unfold,
} from '../doors.mjs';

/** A connected WebSocket with its activity. */
export const realtimeWindow = {
    name: 'realtime-window',
    kind: 'docs',
    app: 'async',
    data: 'shop.realtime.mandor.yaml',
    workspace: 'Shop',
    size: [1104, 692],
    async steps({ page, say }) {
        await chooseEnvironment(page, 'Local');
        await openConnection(page, 'Ticket feed');
        await unfold(page, 'Agents');
        await openItem(page, 'Subscribe to a ticket', 'Tickets');
        await connect(page, say);
        await sendMessage(page, say, 2);
    },
};
