import { openItem } from '../doors.mjs';

/** A message of a collection read without a connection. */
export const realtimeMessage = {
    name: 'realtime-message',
    kind: 'docs',
    app: 'async',
    data: 'shop.realtime.mandor.yaml',
    workspace: 'Shop',
    size: [1104, 720],
    frame: () => ({ x: 268, y: 79, width: 836, height: 590 }),
    async steps({ page, say }) {
        await openItem(page, 'Subscribe to a ticket', 'Tickets');
        await page.getByRole('button', { exact: true, name: say('sheet:edit') }).click();
        await page.getByText(say('sheet:openMessage')).waitFor();
    },
};
