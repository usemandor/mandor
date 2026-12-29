import { manageFromTitle, unfold } from '../doors.mjs';

/** The page of the workspaces of an origin. */
export const appsWorkspaces = {
    name: 'apps-workspaces',
    kind: 'docs',
    app: 'sync',
    data: 'shop.request.mandor.yaml',
    workspace: 'Shop',
    size: [1104, 700],
    async steps({ page, say }) {
        await unfold(page, 'Orders');
        await manageFromTitle(page, 'Shop', say('workspace:manage'));
        await page.getByRole('heading', { level: 1 }).waitFor();
    },
    frame: () => ({ x: 0, y: 0, width: 1104, height: 460 }),
};
