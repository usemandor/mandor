// A rename that cannot finish leaves the workspace as it was, and says which file stopped it.
import { chmod, mkdir, readdir } from 'node:fs/promises';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { atomicWrite } from '../../src/disk/atomic-write.js';
import { ModelRenameError } from '../../src/named-model/model-rename-error.js';
import { renameComponent } from '../../src/named-model/rename-component.js';
import { modelsWorkspace } from './models-workspace.js';
import { FILES } from './shop-files.js';

vi.mock('../../src/disk/atomic-write.js', { spy: true });

const WRITTEN = Object.keys(FILES);

let workspace: Awaited<ReturnType<typeof modelsWorkspace>>;
let write: typeof atomicWrite;

beforeEach(async () => {
    workspace = await modelsWorkspace(FILES);
    ({ atomicWrite: write } = await vi.importActual<{ atomicWrite: typeof atomicWrite }>(
        '../../src/disk/atomic-write.js',
    ));
});

afterEach(async () => {
    vi.mocked(atomicWrite).mockReset();
    vi.mocked(atomicWrite).mockImplementation(write);
    await workspace.dispose();
});

/** Every file as it was before anything was asked, and no temporary left beside them. */
async function expectUntouched(): Promise<void> {
    for (const path of WRITTEN) {
        expect(await workspace.read(path), path).toBe(FILES[path as keyof typeof FILES]);
    }

    const models = await readdir(workspace.at('models'));

    expect(models.filter((name) => name.endsWith('.tmp'))).toEqual([]);
    expect(models).toContain('Order.model.yaml');
}

/** Lets a file, and the folder that holds it, take writes or refuse them. */
async function setWritable(folder: string, file: string, writable: boolean): Promise<void> {
    await chmod(workspace.at(folder), writable ? 0o755 : 0o555);
    await chmod(workspace.at(`${folder}/${file}`), writable ? 0o644 : 0o444);
}

async function failureOf(rename: Promise<unknown>): Promise<ModelRenameError> {
    const error: unknown = await rename.catch((thrown: unknown) => thrown);

    expect(error).toBeInstanceOf(ModelRenameError);

    return error as ModelRenameError;
}

describe('a rename that cannot finish', () => {
    it('puts back every text when a file does not let itself be written', async () => {
        await setWritable('connections', 'chat.yaml', false);

        try {
            const error = await failureOf(
                renameComponent(workspace.root, 'w1', { kind: 'model', name: 'Order' }, 'Purchase'),
            );

            expect(error.file).toBe('workspaces/w1/connections/chat.yaml');
            expect(error.left).toEqual([]);
            expect(error.message).toContain('connections/chat.yaml');
            expect(error.message).not.toContain(workspace.root);
        } finally {
            await setWritable('connections', 'chat.yaml', true);
        }

        await expectUntouched();
    });

    it('puts back every text when the model itself cannot take the name', async () => {
        await mkdir(workspace.at('models/Purchase.model.yaml/held'), { recursive: true });

        const error = await failureOf(
            renameComponent(workspace.root, 'w1', { kind: 'model', name: 'Order' }, 'Purchase'),
        );

        expect(error.file).toBe('workspaces/w1/models/Order.model.yaml');
        await expectUntouched();
    });

    it('gives the model its name back when its place in the order cannot be kept', async () => {
        vi.mocked(atomicWrite).mockImplementation((path, text) =>
            path.endsWith('models.yaml')
                ? Promise.reject(new Error('disk full'))
                : write(path, text),
        );

        const error = await failureOf(
            renameComponent(workspace.root, 'w1', { kind: 'model', name: 'Order' }, 'Purchase'),
        );

        expect(error.file).toBe('workspaces/w1/models/models.yaml');
        await expectUntouched();
    });

    it('names what stayed with the new name when it could not be put back either', async () => {
        let writes = 0;

        // The chat lands once and refuses to be written back; the request never lands.
        vi.mocked(atomicWrite).mockImplementation((path, text) => {
            const chat = path.endsWith('chat.yaml');

            writes += chat ? 1 : 0;

            return path.endsWith('create.yaml') || (chat && writes > 1)
                ? Promise.reject(Object.assign(new Error('held'), { code: 'EBUSY' }))
                : write(path, text);
        });

        const error = await failureOf(
            renameComponent(workspace.root, 'w1', { kind: 'model', name: 'Order' }, 'Purchase'),
        );

        expect(error.left).toEqual(['workspaces/w1/connections/chat.yaml']);
        expect(error.message).toContain('EBUSY');
        expect(error.message).toContain('connections/chat.yaml');
    });
});

describe('what a rename says of a refusal', () => {
    it.each([undefined, 'a text', new Error('no code')])('is told without a code for %s', (why) => {
        const error = new ModelRenameError({ file: 'a.yaml', reason: why, left: [] });

        expect(error.message).toBe(
            'The model was not renamed: a.yaml could not be written. Nothing changed.',
        );
    });
});
