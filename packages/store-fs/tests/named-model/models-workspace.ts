import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

/** A workspace on disk with the files a test says, by their path under the workspace. */
export async function modelsWorkspace(files: Record<string, string> = {}) {
    const root = await mkdtemp(join(tmpdir(), 'models-'));
    const at = (path: string) => join(root, 'workspaces', 'w1', ...path.split('/'));

    for (const [path, text] of Object.entries(files)) {
        await mkdir(dirname(at(path)), { recursive: true });
        await writeFile(at(path), text);
    }

    return {
        root,
        at,
        read: (path: string) => readFile(at(path), 'utf8'),
        dispose: () => rm(root, { force: true, recursive: true, maxRetries: 10 }),
    };
}
