import { mkdir, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';

import { expect, test, type ElectronApplication, type Page } from '@playwright/test';

import { expectFirstRun } from './support/first-run.js';
import { importWorkspace, openWorkspacesPanel } from './support/workspace-doc.js';
import { launch, makeSandbox } from './support/launch-app.js';

const WORKSPACE = `mandor: workspace
formatVersion: 1
app: async
workspace: {name: Pagos}
connections:
  - {id: prod, name: Producción, transport: websocket, url: 'wss://{{host}}/salas', environmentId: prod, headers: []}
  - {id: demo, name: Demo, transport: websocket, url: 'wss://demo.test', environmentId: null, headers: []}
environments:
  - {id: prod, name: Producción, variables: [{name: host, value: ws.pagos.test, enabled: true, secret: false}]}
docs:
  - {name: a.md, title: Primeros pasos, text: "---\\ntitle: Primeros pasos\\n---\\n# Pide una clave\\n"}
  - {name: b.md, title: Interno, text: "---\\ntitle: Interno\\n---\\nSolo para el equipo.\\n"}
collections:
  - name: Cobros
    items:
      - {kind: message, name: Cobro creado, body: {channel: cobros, payload: '{}', payloadType: json}}
`;

/** The export dialog of the collection, with one server and one doc clicked, up to the file it writes. */
async function exportPicked(page: Page, file: string): Promise<string> {
    const collections = page.locator('[data-part="collection-tree"]');
    const collection = collections.getByRole('treeitem', { level: 1 }).first();

    await collection.getByRole('button', { name: 'Row options' }).click();
    await page.getByRole('menuitem', { name: 'Export…' }).click();

    const tree = page.locator('[data-part="choice-tree"]');

    // What a collection takes along starts folded.
    for (const name of ['Servers', 'Documents']) {
        await tree.getByRole('treeitem', { exact: true, name }).click();
    }

    for (const name of ['Producción', 'Primeros pasos']) {
        await tree.getByRole('treeitem', { name }).getByRole('checkbox').click();
    }

    await page.getByRole('button', { name: 'Export', exact: true }).click();
    await expect(page.getByRole('dialog')).toBeHidden();

    return readFile(file, 'utf8');
}

/** What a client gets is what was picked: no connection and no doc is in until it is marked. */
test('a collection leaves with the servers and the docs a person picks for it', async () => {
    const sandbox = await makeSandbox();
    const exportsDir = join(sandbox.root, 'exports');

    await mkdir(exportsDir, { recursive: true });

    let running: ElectronApplication | undefined;

    try {
        const { app, page } = await launch(sandbox.userDataDir, sandbox.defaultRepoRoot, {
            MANDOR_SAVE_DIR: exportsDir,
        });

        running = app;

        await expectFirstRun(page);
        await openWorkspacesPanel(page, 'Personal');
        await importWorkspace(page, WORKSPACE);
        await expect(page.getByRole('button', { exact: true, name: 'Pagos' })).toBeVisible();

        const exported = await exportPicked(page, join(exportsDir, 'cobros.yaml'));

        expect(exported).toContain('host: "{host}"');
        expect(exported).toContain('default: ws.pagos.test');
        expect(exported).not.toContain('demo.test');
        expect(exported).toMatch(/# Primeros pasos\n+ +## Pide una clave/u);
        expect(exported).not.toContain('Interno');
    } finally {
        if (running !== undefined) {
            await running.close();
        }

        await rm(sandbox.root, { force: true, maxRetries: 10, recursive: true });
    }
});
