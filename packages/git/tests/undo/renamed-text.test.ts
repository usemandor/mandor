import { describe, expect, it } from 'vitest';

import { renamedText } from '../../src/undo/renamed-text.js';

describe('a text of the repo carrying another name', () => {
    it('keeps the comments and the other keys of a yaml', () => {
        expect(renamedText('a.yaml', '# mine\nname: A # first\nurl: x\n', 'A 2')).toBe(
            '# mine\nname: A 2 # first\nurl: x\n',
        );
    });

    it('writes the title of a doc and keeps what it says', () => {
        const text = renamedText('a.md', '---\ntitle: A\n---\n\nname: body\n', 'A 2');

        expect(text).toContain('title: A 2');
        expect(text).toContain('name: body');
    });

    it('is null for a yaml that cannot be written again', () => {
        expect(renamedText('a.yaml', 'name: A\n  url: [\n', 'A 2')).toBeNull();
    });
});
