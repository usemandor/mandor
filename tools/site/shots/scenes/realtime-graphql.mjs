import { connect, openConnection, openItem, sendMessage } from '../doors.mjs';

/** A GraphQL subscription with its documentation. */
export const realtimeGraphql = {
    name: 'realtime-graphql',
    kind: 'docs',
    app: 'async',
    data: 'shop.realtime.mandor.yaml',
    workspace: 'Shop',
    size: [1104, 692],
    async steps({ page, say }) {
        await openConnection(page, 'Ticket updates');
        await openItem(page, 'TicketChanged', 'Tickets');
        await connect(page, say);
        await sendMessage(page, say, 2);
        await page.getByRole('button', { exact: true, name: say('graphql:schemaFetch') }).click();
        await page.locator('[data-part="schema-docs-head"]').waitFor();
    },
};
