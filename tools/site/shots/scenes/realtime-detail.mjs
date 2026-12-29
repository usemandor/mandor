import { connect, openConnection, openItem, sendMessage } from '../doors.mjs';

/** The detail of one frame below the activity. */
export const realtimeDetail = {
    name: 'realtime-detail',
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
        await page.locator('[data-part="activity-row"][data-reply="true"]').click();
        await page.locator('[data-part="activity-detail"]').waitFor();
    },
    frame: () => ({ x: 694, y: 138, width: 418, height: 532 }),
};
