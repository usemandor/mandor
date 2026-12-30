import { describe, expect, it } from 'vitest';

import { claimOfContent } from '../../src/resource/content-parts.js';
import { followedContent } from '../../src/resource/followed-content.js';

type Row = { key: string; value: string; enabled: boolean };

function row(key: string, value = ''): Row {
    return { key, value, enabled: true };
}

function content(url: string, query: Row[]): Record<string, unknown> {
    return { name: 'List', url, query };
}

/** What following a document gives a request that read `was` when it came in. */
function follow(
    was: Record<string, unknown>,
    held: Record<string, unknown>,
    brought: Record<string, unknown>,
) {
    const claims = { claimed: claimOfContent('a', was), brought: claimOfContent('b', brought) };

    return followedContent(claims, held, brought);
}

const WAS = content('/a', [row('limit'), row('sort')]);

describe('following a document part by part', () => {
    it('takes each part the person had not touched and keeps theirs', () => {
        const held = { ...content('/a', [row('limit', '20'), row('sort')]), scripts: { on: 1 } };
        const brought = content('/b', [row('limit'), row('sort'), row('page')]);
        const followed = follow(WAS, held, brought);

        expect(followed.content).toEqual({
            ...content('/b', [row('limit', '20'), row('sort'), row('page')]),
            scripts: { on: 1 },
        });
        expect(followed).toMatchObject({ takes: true, kept: [] });
    });

    it('keeps and names a part both changed', () => {
        const followed = follow(WAS, { ...WAS, url: '/mine' }, { ...WAS, url: '/b' });

        expect(followed).toMatchObject({ takes: false, kept: [{ part: 'url' }] });
        expect(followed.content['url']).toBe('/mine');
    });

    it('drops a row the document dropped, and keeps one a person typed in', () => {
        const held = content('/a', [row('limit', '20'), row('sort')]);
        const followed = follow(WAS, held, content('/a', []));

        expect(followed.content['query']).toEqual([row('limit', '20')]);
        expect(followed.kept).toEqual([{ part: 'query', detail: 'limit' }]);
    });

    it('leaves a row the person deleted deleted while the document says the same', () => {
        const followed = follow(
            WAS,
            content('/a', [row('sort')]),
            content('/b', [row('limit'), row('sort')]),
        );

        expect(followed.content['query']).toEqual([row('sort')]);
    });
});
