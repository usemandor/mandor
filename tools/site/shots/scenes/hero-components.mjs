import { chooseEnvironment, openSection } from '../doors.mjs';

/** A model with the ones it calls read in their place, beside the components of the workspace. */
export const heroComponents = {
    name: 'components',
    kind: 'site',
    app: 'sync',
    data: 'hero.request.mandor.yaml',
    workspace: 'Personal',
    size: [1280, 800],
    async steps({ page, say }) {
        await chooseEnvironment(page, 'Local');
        await openSection(page, say('models:componentsHeading'));
        await page.getByRole('treeitem', { exact: true, name: 'Order' }).dblclick();
        await page.locator('[data-part="code-editor"]').first().waitFor();
        await page
            .getByRole('button', { name: say('models:lentShow').replace('{{name}}', 'Customer') })
            .click();
        await page
            .getByRole('button', { name: say('models:openField').replace('{{name}}', 'customer') })
            .click();
    },
};
