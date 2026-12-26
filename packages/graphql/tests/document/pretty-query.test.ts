import { describe, expect, it } from 'vitest';

import { prettyQuery } from '../../src/document/pretty-query.js';

describe('laying out a query', () => {
    it('prints a query anew, one field to a line, as GraphiQL prettifies it', async () => {
        expect(await prettyQuery('query A($id: ID){a(id:$id) b{c}}')).toBe(
            'query A($id: ID) {\n  a(id: $id)\n  b {\n    c\n  }\n}',
        );
    });

    it('keeps every comment beside what it comments', async () => {
        expect(await prettyQuery('# all of it\n{a # the first\n# the second\n b}')).toBe(
            '# all of it\n{\n  a # the first\n  # the second\n  b\n}',
        );
    });

    it('leaves a query that does not parse to its author', async () => {
        expect(await prettyQuery('{ a')).toBeNull();
        expect(await prettyQuery('')).toBeNull();
        expect(await prettyQuery('# only a comment')).toBeNull();
    });
});
