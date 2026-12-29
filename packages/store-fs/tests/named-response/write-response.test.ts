import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { writeResponse } from '../../src/named-response/write-response.js';
import { modelsWorkspace } from '../named-model/models-workspace.js';
import { NOT_FOUND, RESPONSES } from './shop-responses.js';

let workspace: Awaited<ReturnType<typeof modelsWorkspace>>;

beforeEach(async () => {
    workspace = await modelsWorkspace(RESPONSES);
});

afterEach(async () => {
    await workspace.dispose();
});

describe('a change to a shared response', () => {
    it('writes what changed over its file, comments kept', async () => {
        await writeResponse(workspace.root, 'w1', 'NotFound', { status: '410' });

        expect(await workspace.read('models/NotFound.response.yaml')).toBe(
            NOT_FOUND.replace("'404'", "'410'"),
        );
    });

    it('takes out a key that was emptied', async () => {
        await writeResponse(workspace.root, 'w1', 'NotFound', { body: '', headers: [] });

        expect(await workspace.read('models/NotFound.response.yaml')).not.toContain('body:');
    });

    it('is refused for one that is not there', async () => {
        await expect(writeResponse(workspace.root, 'w1', 'Nobody', {})).rejects.toThrow('Nobody');
    });
});
