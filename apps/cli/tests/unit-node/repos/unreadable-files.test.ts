import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { reasonOf, unreadableFiles } from '../../../src/repos/unreadable-files.js';

describe('why a file cannot be read', () => {
    it.each([
        [
            'YAMLParseError: Map keys must be unique at line 3, column 1:\n\n  token: hunter2\n  ^',
            'YAMLParseError: Map keys must be unique at line 3, column 1',
        ],
        [
            'ReferenceError: Unresolved alias (set the anchor before): hunter2',
            'ReferenceError: Unresolved alias (set the anchor before)',
        ],
        [
            'FormatError: Invalid format: url: Invalid input',
            'FormatError: Invalid format: url: Invalid input',
        ],
        ["Error: EACCES: permission denied, open '/home/ana/a.yaml'", 'Error: EACCES'],
    ])('says %j without what it quotes', (message, reason) => {
        expect(reasonOf(message)).toBe(reason);
    });

    it('names each file by its place in the repo, with the name it still says', () => {
        const root = join('repo', 'local');
        const path = join(root, 'workspaces', 'chat', 'broken.yaml');

        expect(unreadableFiles(root, [{ path, message: 'Error: no', name: 'Broken' }])).toEqual([
            { file: 'workspaces/chat/broken.yaml', name: 'Broken', reason: 'Error: no' },
        ]);
    });
});
