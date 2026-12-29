import { chooseEnvironment, openItem, send } from '../doors.mjs';

/** A GraphQL request with its schema beside it. */
export const requestGraphql = {
    name: 'request-graphql',
    kind: 'docs',
    app: 'sync',
    data: 'shop.request.mandor.yaml',
    workspace: 'Shop',
    size: [1440, 800],
    values: { ms: ['18 ms'] },
    async steps({ page, say }) {
        await chooseEnvironment(page, 'Local');
        await openItem(page, 'Paid orders');
        await send(page, say);
        await page.getByRole('button', { exact: true, name: say('graphql:schemaFetch') }).click();
        await page.locator('[data-part="schema-docs-head"]').waitFor();
    },
};
