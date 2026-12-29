import { around } from '../doors.mjs';

/** The environments of a workspace, a secret among them. */
export const requestEnvironment = {
    name: 'request-environment',
    kind: 'docs',
    app: 'sync',
    data: 'shop.request.mandor.yaml',
    workspace: 'Shop',
    size: [1120, 700],
    async steps({ page, say }) {
        await page.locator('[data-part="title-environment"]').getByRole('button').click();
        await page.getByRole('menuitem', { exact: true, name: say('environment:manage') }).click();
        await page.getByRole('dialog').waitFor();
    },
    async frame({ page }) {
        const box = await around(page.getByRole('dialog'));

        return { ...box, height: 298 };
    },
};
