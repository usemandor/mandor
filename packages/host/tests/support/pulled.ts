import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { stepDepsOf } from '../../src/sync/step-deps.js';

/** The text a colleague left in a file arrives from the origin, by the door the sync uses. */
export async function pulled(root: string, path: string, text: string): Promise<void> {
    const access = () => Promise.resolve({ url: 'file:///remote.git' });

    await writeFile(join(root, path), text, 'utf8');
    await stepDepsOf({ root }, access, () => undefined).followed([path]);
}
