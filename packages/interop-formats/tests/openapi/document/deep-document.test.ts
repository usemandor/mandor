import { describe, expect, it, onTestFinished, vi } from 'vitest';

import {
    followedAll,
    unrollsTooFar,
    withModelsApart,
} from '../../../src/openapi/document/deep-document.js';
import { layeredDocument } from '../support/layered-document.js';
import { parseOpenapiDocument } from '../../../src/openapi/document/parse-openapi-document.js';
import { chainDocument } from '../support/chain-document.js';

const NODE = { type: 'object', properties: { child: { $ref: '#/components/schemas/Node' } } };

/** Past the depth the parser follows, which is a count of its own and not the stack's. */
const TOO_DEEP = 600;

/**
 * The stack runs out on the copy of the documents told apart, as it does on a real one. It is made
 * to: how deep a stack goes differs from one system and one run to the next.
 */
function runOutOn(copied: (text: string) => boolean): void {
    const copy = structuredClone;
    const spy = vi.spyOn(globalThis, 'structuredClone').mockImplementation((value) => {
        if (copied(JSON.stringify(value))) {
            throw new RangeError('Maximum call stack size exceeded');
        }

        return copy(value);
    });

    onTestFinished(() => {
        spy.mockRestore();
    });
}

describe('a document whose models chain too deep for the parser', () => {
    it('is checked with what its models cite of one another left out', () => {
        const apart = withModelsApart({
            components: { schemas: { Node: { allOf: [NODE] } } },
            definitions: { Old: NODE },
            paths: {},
        });

        expect(apart).toMatchObject({
            components: { schemas: { Node: { allOf: [{ properties: { child: {} } }] } } },
            definitions: { Old: { properties: { child: {} } } },
        });
    });

    it('is followed by hand, a loop staying a reference and what stands beside one kept', () => {
        const followed = followedAll({
            components: { schemas: { Node: NODE, Text: { type: 'string' } } },
            node: { $ref: '#/components/schemas/Node' },
            text: { $ref: '#/components/schemas/Text', description: 'said here' },
            away: { $ref: 'https://example.com/a.json' },
        });

        expect(followed['node']).toEqual(NODE);
        expect(followed['text']).toEqual({ type: 'string', description: 'said here' });
        expect(followed['away']).toEqual({ $ref: 'https://example.com/a.json' });
    });

    it('enters with a chain of 300 models', async () => {
        const { document } = await parseOpenapiDocument(chainDocument(300));

        expect(JSON.stringify(document['paths'])).toContain('"type":"string"');
    });

    it('says what is wrong with one that is also invalid, not that it nests too deeply', async () => {
        const chain = JSON.parse(chainDocument(TOO_DEEP)) as Record<string, unknown>;
        const failed = parseOpenapiDocument(JSON.stringify({ ...chain, info: {} }));

        await expect(failed).rejects.toThrow(/title|version/);
    });

    it('says in one short sentence what does not fit, without the way there', async () => {
        // Read a second time, with what its models cite of one another left out.
        runOutOn((text) => !text.includes('"next":{"$ref"'));

        const failed = parseOpenapiDocument(chainDocument(TOO_DEEP));

        await expect(failed).rejects.toThrow('The schemas of "/a" nest too deeply');
    });
});

describe('a document whose models share one another layer upon layer', () => {
    const layered = (count: number): Record<string, unknown> =>
        JSON.parse(layeredDocument(count)) as Record<string, unknown>;

    it('is told apart from one that can be followed', () => {
        expect(unrollsTooFar(layered(4))).toBe(false);
        expect(unrollsTooFar(layered(23))).toBe(true);
    });

    it('keeps as written the reference to a model too large to write out', () => {
        expect(JSON.stringify(followedAll(layered(23))).length).toBeLessThan(10_000_000);
    });

    it('names the document where the stack ran out without saying where', async () => {
        runOutOn(() => true);

        await expect(parseOpenapiDocument(chainDocument(1))).rejects.toThrow(
            'The schemas of "the document" nest too deeply',
        );
    });
});
