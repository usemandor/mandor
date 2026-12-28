import { describe, expect, it } from 'vitest';

import { selfRenaming } from '../../src/named-model/renamed-text.js';

const TREE = `# a list
schema: |-
  {"type": "object", "properties": {"next": {"$ref": "Node"}, "note": {"const": "Node"}}}
`;

describe('the text of a model that calls itself, once renamed', () => {
    it('calls itself by its new name and keeps the rest as written, for every name asked', () => {
        const renaming = selfRenaming(TREE, 'Node');

        for (const name of ['Link', 'Branch']) {
            expect(renaming?.(name)).toBe(TREE.replace('{"$ref": "Node"}', `{"$ref": "${name}"}`));
        }
    });

    it('is none for a model that does not call itself, or for a file nobody can read', () => {
        expect(selfRenaming(TREE, 'Other')).toBeUndefined();
        expect(selfRenaming('schema: [unclosed', 'Node')).toBeUndefined();
    });
});
