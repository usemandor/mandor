import { manageFromTitle, openItem, unfold } from '../doors.mjs';
import { changeUrlElsewhere, shareOrigin } from '../shared-copy.mjs';

const ORIGIN = 'Team';

/** The shared origin added from the page of origins, as a person adds one. */
async function addSharedOrigin({ page, say }, url) {
    await manageFromTitle(page, 'Local', say('origins:manage'));
    await page.getByRole('button', { name: say('origins:addAction') }).click();
    const dialog = page.getByRole('dialog');

    await dialog.getByRole('textbox', { name: say('origins:addName') }).fill(ORIGIN);
    await dialog.getByRole('textbox', { name: say('origins:addUrl') }).fill(url);
    await dialog.getByRole('button', { exact: true, name: say('origins:addSubmit') }).click();
    await page.locator('[data-part="origin-row"]').filter({ hasText: ORIGIN }).waitFor();
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'hidden' });
}

async function openOrigin(page) {
    await page.getByRole('button', { exact: true, name: 'Local' }).first().click();
    await page.getByRole('menu').getByText(ORIGIN, { exact: true }).click();
    await page.getByRole('button', { exact: true, name: ORIGIN }).waitFor();
}

/** Two people change the same address: the page where the person picks what stays. */
export const appsConflict = {
    name: 'apps-conflict',
    kind: 'docs',
    app: 'sync',
    data: 'shop.request.mandor.yaml',
    workspace: 'Shop',
    size: [1104, 700],
    async steps({ page, sandbox, say }) {
        await addSharedOrigin(
            { page, say },
            await shareOrigin(sandbox, { request: 'List orders' }),
        );
        await openOrigin(page);
        await unfold(page, 'Orders');
        await openItem(page, 'List orders');
        const address = page.getByRole('textbox', { name: 'URL' });

        await address.click();
        await page.keyboard.press('ControlOrMeta+a');
        await page.keyboard.insertText('http://127.0.0.1:4010/orders/open');
        await changeUrlElsewhere(sandbox, {
            request: 'List orders',
            url: 'http://127.0.0.1:4010/orders/recent',
        });
        await page.keyboard.press('ControlOrMeta+s');
        await page
            .getByRole('button', { exact: true, name: say('origins:resolveConflict') })
            .first()
            .click();
        await page.getByRole('heading', { level: 1, name: 'List orders' }).waitFor();
    },
    frame: () => ({ x: 0, y: 0, width: 1104, height: 460 }),
};
