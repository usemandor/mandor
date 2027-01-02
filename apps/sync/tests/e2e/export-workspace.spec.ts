// A whole workspace out in every format and back in from what each one wrote.

import { mkdir, readdir, readFile, rm } from 'node:fs/promises';
import { join, posix } from 'node:path';

import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { parse } from 'yaml';

import {
    applyImport,
    expectRead,
} from '../../../../packages/exchange/tests/support/import-dialog.js';
import { FULL_SYNC_WORKSPACE } from '../../../../packages/interop-formats/tests/conformance/full-sync-workspace.js';
import { mandorTextOf } from '../../../../packages/interop-formats/tests/conformance/support/sample-text.js';
import { chooseOnOpenWorkspace, openWorkspacesPanel } from './support/exchange-flow.js';
import { launch, makeSandbox, type Sandbox } from './support/launch-app.js';
import { bringIn, filesOnDisk } from './support/workspace-trip.js';

// One app and one workspace run through every test: each one goes back to it.
test.describe.configure({ mode: 'serial' });

const NAME = FULL_SYNC_WORKSPACE.name;

/** The files that say what a group declares, and not one request of it. */
const GROUPS = /\/(collection|folder|collections)\.yaml$/u;

type Variable = { name: string; value: string; secret: boolean; enabled?: boolean };

type Row = { kind?: string; value: string };

type Body = { type: string; file?: string; fields?: Row[] };

type Call = { method: string; message: string };

type Item = {
    kind?: string;
    method?: string;
    url?: string;
    body?: Body;
    grpc?: Call;
    variables?: Variable[];
};

/** What a line of a form says outside Mandor: the rest of it is Mandor's own. */
const ROW_KEYS = new Set(['key', 'value', 'enabled', 'kind', 'description']);

/** What every format keeps: each request with its method, url and body, and each open variable in use. */
type Held = { requests: Record<string, unknown>; variables: string[] };

/** The kinds of item a format has no place for: its export says so and leaves them out. */
const LEFT_OUT: Record<string, readonly string[]> = { Postman: ['grpc'] };

let sandbox: Sandbox;
let exportsDir: string;
let app: ElectronApplication;
let page: Page;

function isRequest(label: string): boolean {
    return label.startsWith('collections/') && !GROUPS.test(label);
}

function rowKept(row: Row): unknown {
    const kept = Object.fromEntries(Object.entries(row).filter(([key]) => ROW_KEYS.has(key)));

    // A document of another tool names a file by its name alone: it is read from the repo root.
    return row.kind === 'file' ? { ...kept, value: posix.basename(row.value) } : kept;
}

/**
 * A body as another format keeps it: none has where to say which slot holds the file each person
 * chooses, and the import names it again.
 */
function bodyKept({ file, fields, ...body }: Body = { type: 'none' }): unknown {
    return {
        ...Object.fromEntries(Object.entries(body).filter(([key]) => key !== 'local')),
        ...(file === undefined ? {} : { file: posix.basename(file) }),
        ...(fields === undefined ? {} : { fields: fields.map(rowKept) }),
    };
}

async function heldOnDisk(name: string, leftOut: readonly string[] = []): Promise<Held> {
    const files = await filesOnDisk(sandbox.repoRoot, name);
    const read = files
        .filter(([label]) => label.endsWith('.yaml'))
        .map(([label, text]) => [label, parse(text) as Item] as const);

    const variables = read.flatMap(([label, { variables: own = [] }]) =>
        own
            .filter(({ secret, enabled }) => !secret && enabled !== false)
            .map((each) => `${label}:${each.name}=${each.value}`),
    );

    return {
        requests: Object.fromEntries(
            read
                .filter(([label, { kind = '' }]) => isRequest(label) && !leftOut.includes(kind))
                .map(([label, { method, url, body, grpc }]) => [
                    label,
                    { method, url, body: bodyKept(body), call: [grpc?.method, grpc?.message] },
                ]),
        ),
        // The same environment said twice is one here; two that differ are two entries.
        variables: [...new Set(variables)].sort(),
    };
}

/** The name of the workspace the title row says is open. */
async function openName(): Promise<string> {
    const picker = page.getByRole('button', { name: new RegExp(`^${NAME}`) });

    return (await picker.first().innerText()).trim();
}

/** Back to the sample from whichever copy the last import left open. */
async function openSample(): Promise<void> {
    const current = await openName();

    if (current === NAME) {
        return;
    }

    await page.getByRole('button', { exact: true, name: current }).click();
    await page.getByRole('menu').getByText(NAME, { exact: true }).click();
    await expect(page.getByRole('button', { exact: true, name: NAME })).toBeVisible();
}

/** The whole workspace written in a format to a folder of its own, and the card gone. */
async function exportAs(format: string): Promise<string> {
    const folder = join(exportsDir, format);

    await mkdir(folder, { recursive: true });
    await app.evaluate((_electron, dir) => {
        process.env['MANDOR_SAVE_DIR'] = dir;
    }, folder);
    await openSample();
    await openWorkspacesPanel(page, NAME);
    await chooseOnOpenWorkspace(page, 'Export');
    await page.locator('[data-part="export-format"]').click();
    await page
        .locator('[role^="menuitem"]')
        .filter({ hasText: new RegExp(`^${format}$`, 'u') })
        .click();
    await expect(
        page.locator('[data-part="choice-tree"]').getByRole('treeitem').first(),
    ).toHaveText(NAME);
    await page.getByRole('button', { exact: true, name: 'Export' }).click();
    await expect(page.getByRole('dialog')).toBeHidden();
    // The card comes out where the button was, and it waits while the pointer rests on it.
    await page.mouse.move(0, 0);
    await expect(page.locator('[data-part="corner-card"]')).toHaveCount(0);

    return folder;
}

/** The folder of an export read back through the folder button, as a workspace of its own. */
async function bringFolderIn(folder: string): Promise<void> {
    await app.evaluate((_electron, dir) => {
        process.env['MANDOR_OPEN_DIR'] = dir;
    }, folder);
    await openWorkspacesPanel(page, NAME);
    await page.getByRole('button', { name: 'Import a workspace' }).click();
    await page.getByRole('button', { exact: true, name: 'Choose folder' }).click();
    await expectRead(page);
    await applyImport(page);
}

/** The workspaces of the disk that were not there before. */
async function added(before: readonly string[]): Promise<string[]> {
    const now = await readdir(join(sandbox.repoRoot, 'workspaces'));

    return now.filter((directory) => !before.includes(directory));
}

async function nameOf(directory: string): Promise<string> {
    const file = join(sandbox.repoRoot, 'workspaces', directory, 'workspace.yaml');

    return (parse(await readFile(file, 'utf8')) as { name: string }).name;
}

/** Every file under a folder with its text. */
async function written(folder: string): Promise<Record<string, string>> {
    const entries = await readdir(folder, { recursive: true, withFileTypes: true });
    const files = entries.filter((entry) => entry.isFile());
    const texts = await Promise.all(
        files.map(async (entry) => {
            const path = join(entry.parentPath, entry.name);

            return [path, await readFile(path, 'utf8')] as const;
        }),
    );

    return Object.fromEntries(texts);
}

test.beforeAll(async () => {
    sandbox = await makeSandbox();
    exportsDir = join(sandbox.root, 'exports');
    await mkdir(join(sandbox.root, 'origins'), { recursive: true });
    await mkdir(exportsDir, { recursive: true });

    const launched = await launch(sandbox.userDataDir, sandbox.defaultRepoRoot, {
        MANDOR_SAVE_DIR: exportsDir,
    });

    app = launched.app;
    page = launched.page;
    await expect(page.getByRole('button', { exact: true, name: 'Personal' })).toBeVisible();
    await bringIn(page, 'Personal', await mandorTextOf('sync', FULL_SYNC_WORKSPACE), NAME);
});

test.afterAll(async () => {
    await app.close();
    await rm(sandbox.root, { force: true, maxRetries: 10, recursive: true });
});

for (const format of ['Postman', 'Insomnia', 'Bruno']) {
    test(`a workspace leaves in ${format} and its requests and variables come back @sistema`, async () => {
        const [own = ''] = await readdir(await exportAs(format));
        const before = await readdir(join(sandbox.repoRoot, 'workspaces'));

        await bringFolderIn(join(exportsDir, format, own));
        await expect.poll(async () => (await added(before)).length).toBe(1);

        const [copy = ''] = await added(before);
        const sample = await heldOnDisk(NAME, LEFT_OUT[format]);

        expect(Object.keys(sample.requests).length).toBeGreaterThan(20);
        // A copy may say more: a format with no globals writes them into each collection.
        await expect
            .poll(async () => heldOnDisk(await nameOf(copy)))
            .toEqual({
                requests: sample.requests,
                variables: expect.arrayContaining(sample.variables) as string[],
            });
    });
}

test('a second export to the same folder writes beside the first and changes none of it @sistema', async () => {
    const folder = join(exportsDir, 'Postman');
    const first = await written(folder);

    await exportAs('Postman');

    await expect(readdir(folder)).resolves.toHaveLength(2);
    expect(await written(folder)).toMatchObject(first);
    expect(Object.keys(await written(folder)).length).toBe(2 * Object.keys(first).length);
});
