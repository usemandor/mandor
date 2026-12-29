import { chooseEnvironment, openItem, send } from '../doors.mjs';

/** The cookies a server set, with one open in the editor. */
export const requestCookies = {
    name: 'request-cookies',
    kind: 'docs',
    app: 'sync',
    data: 'shop.request.mandor.yaml',
    workspace: 'Shop',
    size: [1120, 700],
    async steps({ page, say }) {
        await chooseEnvironment(page, 'Local');
        await openItem(page, 'Sign in');
        await send(page, say);
        await page.getByRole('button', { exact: true, name: say('cookies:button') }).click();
        await page
            .getByRole('dialog')
            .getByRole('button', { exact: true, name: 'session' })
            .click();
        await page.getByRole('dialog').getByText('HttpOnly').waitFor();
    },
};
