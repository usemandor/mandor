import { connect, openConnection, openItem, sendMessage } from '../doors.mjs';

/** A Socket.IO message sent asking for an acknowledgement. */
export const realtimeSocketio = {
    name: 'realtime-socketio',
    kind: 'docs',
    app: 'async',
    data: 'shop.realtime.mandor.yaml',
    workspace: 'Shop',
    size: [1120, 700],
    async steps({ page, say }) {
        await openConnection(page, 'Agents chat');
        await openItem(page, 'Reply to customer', 'Agents');
        await connect(page, say);
        await sendMessage(page, say, 3);
    },
    frame: () => ({ x: 268, y: 82, width: 844, height: 370 }),
};
