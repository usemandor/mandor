import { around, connectionCommand, openConnection } from '../doors.mjs';

/** The settings of a Socket.IO connection. */
export const realtimeSettings = {
    name: 'realtime-settings',
    kind: 'docs',
    app: 'async',
    data: 'shop.realtime.mandor.yaml',
    workspace: 'Shop',
    size: [1120, 700],
    async steps({ page, say }) {
        await openConnection(page, 'Agents chat');
        await connectionCommand(page, say, 'Agents chat', say('connections:settings'));
        await page.getByRole('dialog').waitFor();
    },
    frame: ({ page }) => around(page.getByRole('dialog')),
};
