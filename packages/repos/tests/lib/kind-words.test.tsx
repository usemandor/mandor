import type { ChangeDiffPart } from '@mandor/ipc';
import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { useKindWords } from '../../src/hooks/useKindWords.js';
import { sayClash, sayDiff } from '../../src/lib/kind-words.js';
import { detailOf, Wrapper } from '../support/conflict-fixtures.js';

function words() {
    return renderHook(() => useKindWords(), { wrapper: Wrapper }).result.current;
}

describe('our own words as the app says them (kind-words)', () => {
    it.each([
        ['kind', 'sync', 'Request'],
        ['kind', 'async', 'Realtime'],
        ['kind', 'graphql', 'GraphQL'],
        ['transport', 'websocket', 'WebSocket'],
        ['importOrigin', 'kind: postman', 'Kind: Postman'],
        ['origin', 'kind: har', 'Kind: HAR'],
        ['origin', 'sourceId: sync', 'sourceId: sync'],
        ['kind', 'somethingElse', 'somethingElse'],
        ['content', 'sync', 'sync'],
    ])('says %s %s as %s', (part, written, read) => {
        const rows: ChangeDiffPart['rows'] = [
            { kind: 'added', line: { text: written }, mark: [0, 1] },
        ];
        const [said] = sayDiff([{ name: part, rows }], words());

        expect(said?.rows[0]?.line.text).toBe(read);
        expect(said?.rows[0]?.mark === undefined).toBe(written !== read);
    });

    it('says them on both sides of a clash and in what will be written', () => {
        const detail = detailOf({
            parts: [
                {
                    name: 'kind',
                    rows: [
                        { line: { text: 'sync' } },
                        {
                            units: ['kind'],
                            ours: [{ text: 'sync', mark: [0, 4] }],
                            theirs: [{ text: 'async' }],
                            canBoth: false,
                        },
                    ],
                },
            ],
            result: [{ name: 'kind', lines: [{ text: 'sync' }] }],
        });
        const said = sayClash(detail, words());

        expect(said.parts[0]?.rows).toEqual([
            { line: { text: 'Request' } },
            {
                units: ['kind'],
                ours: [{ text: 'Request' }],
                theirs: [{ text: 'Realtime' }],
                canBoth: false,
            },
        ]);
        expect(said.result[0]?.lines).toEqual([{ text: 'Request' }]);
    });
});
