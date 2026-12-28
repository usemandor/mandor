import { describe, expect, it } from 'vitest';

import { selfRenamedText } from '../../src/named-model/renamed-text.js';

const TREE = `# a list
schema: |-
  {"type": "object", "properties": {"next": {"$ref": "Node"}, "note": {"const": "Node"}}}
`;

describe('the text of a model that calls itself, once renamed', () => {
    it('calls itself by its new name and keeps the rest as written', () => {
        expect(selfRenamedText(TREE, 'Node', 'Link')).toBe(
            TREE.replace('{"$ref": "Node"}', '{"$ref": "Link"}'),
        );
    });

    it('is none for a model that does not call itself, or for a file nobody can read', () => {
        expect(selfRenamedText(TREE, 'Other', 'Link')).toBeUndefined();
        expect(selfRenamedText('schema: [unclosed', 'Node', 'Link')).toBeUndefined();
    });
});
