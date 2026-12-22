import type { RequestLine } from '@mandor/schema';
import { afterEach, describe, expect, it } from 'vitest';

import { splitBarUrl } from '../../../../src/renderer/features/requests/lib/split-bar-url.js';
import { requestsStore } from '../../../../src/renderer/features/requests/requests-store.js';

const RESOURCE = 'mandor://local/requests/item/one';

const PAGE: RequestLine = {
    description: 'Página',
    enabled: true,
    key: 'page',
    meta: { type: 'integer' },
    required: true,
    schema: '{"type":"integer"}',
    value: '1',
};

afterEach(() => {
    requestsStore.getState().reset();
});

describe('what the url bar does to the query of a request', () => {
    it('keeps the row it let go, with what it carried, for the next time it spells it', () => {
        const erased = splitBarUrl(RESOURCE, '/p', [PAGE]);

        expect(erased.query).toEqual([]);
        expect(requestsStore.getState().barMemories[RESOURCE]?.gone).toEqual([PAGE]);

        const back = splitBarUrl(RESOURCE, '/p?page=1', erased.query);

        expect(back.query).toEqual([PAGE]);
        expect(requestsStore.getState().barMemories[RESOURCE]?.gone).toEqual([]);
    });

    it('reads a pair written letter by letter as the one it ends up being', () => {
        const plain: RequestLine = { description: 'Tope', enabled: true, key: 'limit', value: '5' };
        const typed = ['/p?lim', '/p?l', '/p', '/p?limit=5'].reduce(
            (query, text) => splitBarUrl(RESOURCE, text, query).query,
            [plain],
        );

        expect(typed).toEqual([plain]);
        expect(typed[0]).toBe(plain);
    });

    it('does not offer a row to another request', () => {
        splitBarUrl(RESOURCE, '/p', [PAGE]);

        expect(splitBarUrl('mandor://local/requests/item/two', '/p?page=1', []).query).toEqual([
            { enabled: true, key: 'page', value: '1' },
        ]);
    });
});
