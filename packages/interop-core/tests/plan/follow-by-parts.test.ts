import { describe, expect, it } from 'vitest';

import { claimedByParts, followedByParts, claimOfHeld } from '../../src/plan/follow-by-parts.js';
import { fingerprintOf } from '../../src/plan/fingerprint-of.js';
import type { ExistingResource } from '../../src/resource/existing-resource.js';
import type { ImportResource } from '../../src/resource/import-resource.js';

function arriving(fields: Record<string, unknown>, place: 'item' | 'doc' = 'item'): ImportResource {
    return {
        place,
        route: 'shop/list',
        name: 'List',
        fields,
        itemKind: 'request',
        origin: {
            kind: 'openapi',
            sourceId: 's',
            key: 'k',
            fingerprint: fingerprintOf({ name: 'List', ...fields }),
        },
        degradations: [],
    };
}

/** What stands after the import of `was`, reading `fields` now. */
function standing(was: ImportResource, fields: Record<string, unknown>): ExistingResource {
    return {
        place: 'item',
        route: was.route,
        name: was.name,
        origin: claimedByParts(was).origin,
        itemKind: 'request',
        fingerprint: claimOfHeld('item', was.name, fields),
        fields,
    };
}

describe('a request claimed by its parts', () => {
    it('keeps the whole its mapper claimed, and claims each part', () => {
        const resource = arriving({ url: '/a' });

        expect(claimedByParts(resource).origin.fingerprint).toContain(
            `all=${resource.origin.fingerprint ?? ''};`,
        );
    });

    it('leaves the claim of a mapper that hashed less, and of what is not followed', () => {
        const partial = { ...arriving({ url: '/a' }), fields: { url: '/a', more: 1 } };
        const doc = arriving({ text: 'a' }, 'doc');

        expect(claimedByParts(partial)).toBe(partial);
        expect(claimedByParts(doc)).toBe(doc);
    });

    it('follows one a person edited, and not one nobody did', () => {
        const was = arriving({ url: '/a' });
        const now = claimedByParts(arriving({ url: '/b' }));
        const followed = followedByParts(standing(was, { url: '/a', description: 'mine' }), now);

        expect(followed?.resource.fields).toEqual({ url: '/b', description: 'mine' });
        expect(followed?.takes).toBe(true);
        expect(followedByParts(standing(was, was.fields), now)).toBeUndefined();
    });

    it('notes the parts that stayed', () => {
        const was = arriving({ url: '/a' });
        const followed = followedByParts(
            standing(was, { url: '/mine' }),
            claimedByParts(arriving({ url: '/b' })),
        );

        expect(followed?.resource.degradations).toEqual([
            { code: 'keptAsYours', values: {}, kept: [{ parts: [{ part: 'url' }] }] },
        ]);
    });

    it('follows one whose claim was written before parts were told, while the document holds', () => {
        const was = arriving({ url: '/a' });
        const stands = { ...standing(was, { url: '/mine' }), origin: was.origin };
        const followed = followedByParts(stands, claimedByParts(was));

        expect(followed).toMatchObject({ takes: false, edited: true, kept: [] });
    });

    it('takes what a person only added for no edit of what the document says', () => {
        const was = arriving({ url: '/a' });
        const stands = standing(was, { url: '/a', description: 'mine' });

        expect(followedByParts(stands, claimedByParts(was))).toMatchObject({
            takes: false,
            edited: false,
        });
    });
});
