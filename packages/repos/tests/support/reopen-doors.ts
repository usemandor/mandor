// The doors of the runs that close the app and open it again: two test origins to move between,
// a second workspace to stay in, and the ways the origin left behind can be gone by the next start.

import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { expect, type Page } from '@playwright/test';

import {
    addOrigin,
    createWorkspaceIn,
    linkTo,
    LOCAL,
    makeSharedRepo,
    switchToOrigin,
} from './origin-doors.js';

export const LAST_ORIGIN = 'Lab';

const SECOND_WORKSPACE = 'Second';

/** What the window says when it cannot open the origin it was left in. */
const NOT_REOPENED = 'Could not go back to where you left off. You are in Local';

/**
 * Two test origins over repos of this disk, one visited and then the other, and two workspaces
 * made there, the second left in use. Answers the repo of the origin the window stays in.
 */
export async function settleInSecondOrigin(page: Page, root: string): Promise<string> {
    const first = await makeSharedRepo(join(root, 'team'));
    const last = await makeSharedRepo(join(root, 'lab'));

    await addOrigin(page, { name: 'Team', url: await linkTo(first, join(root, 'team-link')) });
    await addOrigin(page, { name: LAST_ORIGIN, url: await linkTo(last, join(root, 'lab-link')) });
    await switchToOrigin(page, LOCAL, 'Team');
    await switchToOrigin(page, 'Team', LAST_ORIGIN);
    // An origin over an empty repo starts with no workspace at all.
    await createWorkspaceIn(page, 'No workspace', 'First');
    await createWorkspaceIn(page, 'First', SECOND_WORKSPACE);

    return last;
}

export async function expectLeftIn(page: Page): Promise<void> {
    await expect(page.getByRole('button', { exact: true, name: LAST_ORIGIN })).toBeVisible();
    await expect(page.getByRole('button', { exact: true, name: SECOND_WORKSPACE })).toBeVisible();
}

export async function expectBackInLocal(page: Page): Promise<void> {
    await expect(page.locator('[data-part="toast"]').getByText(NOT_REOPENED)).toBeVisible();
    await expect(page.getByRole('button', { exact: true, name: LOCAL })).toBeVisible();
}

/** The file that names the origin to open, left as no app can read it. */
export async function breakRememberedOrigin(userDataDir: string): Promise<void> {
    await writeFile(join(userDataDir, 'active-origin.json'), '{', 'utf8');
}

/** The origin taken off the list from outside the window, as the command line does it. */
export async function dropOrigin(userDataDir: string, name: string): Promise<void> {
    const file = join(userDataDir, 'origins.json');
    const listed = JSON.parse(await readFile(file, 'utf8')) as { name: string }[];

    await writeFile(file, JSON.stringify(listed.filter((origin) => origin.name !== name)), 'utf8');
}
