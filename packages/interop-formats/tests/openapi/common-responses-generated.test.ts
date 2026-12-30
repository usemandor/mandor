// Documents drawn from a fixed seed: what leaves after one import leaves the same after another,
// names and the order of the codes included.
import { describe, expect, it } from 'vitest';

import { openapiFormat } from '../../src/index.js';
import { importedWith } from '../conformance/support/read-back.js';
import { seededRandom, seedOf, type SeededRandom } from '../conformance/support/seeded-random.js';

const DOCUMENTS = 150;
const PER_RUN = 15;
const CODES = ['200', '401', '4XX', '5XX', 'default'];
const TAGS = ['', 'A', 'B', 'A / C'];

/** A response of one of the shapes a component takes: bare, a body, named examples, headers. */
function response(says: number): Record<string, unknown> {
    const schema = { type: 'object', properties: { [`p${String(says)}`]: { type: 'string' } } };
    const named = { one: { value: { says } }, two: { description: 'Two', value: { says } } };
    const shapes: Record<string, unknown>[] = [
        {},
        { content: { 'application/json': { schema, example: { says } } } },
        { content: { 'application/json': { schema, examples: named } } },
        { content: { 'application/json': { schema } } },
        { headers: { 'X-Id': { description: 'id', schema: { type: 'integer' } } } },
    ];

    return { description: `says ${String(says)}`, ...shapes[says % shapes.length] };
}

/** What one operation declares under each code: a component, one of its own, or nothing. */
function declared(random: SeededRandom, components: number): Record<string, unknown> {
    const responses = CODES.flatMap((code) => {
        const draw = random.below(20);

        if (draw < 10) {
            const named = draw < 7 ? 0 : random.below(components);

            return [[code, { $ref: `#/components/responses/R${String(named)}` }] as const];
        }

        return draw < 13 ? [[code, response(random.below(10))] as const] : [];
    });

    return responses.length === 0 ? { 200: { description: 'ok' } } : Object.fromEntries(responses);
}

function documentOf(seed: number): Record<string, unknown> {
    const random = seededRandom(seed);
    const components = 1 + random.below(4);
    const paths = Array.from({ length: 1 + random.below(8) }, (_, index) => {
        const tag = TAGS[random.below(TAGS.length)] ?? '';
        const get = {
            operationId: `o${String(index)}`,
            ...(tag !== '' && { tags: [tag] }),
            responses: declared(random, components),
        };

        return [`/o${String(index)}`, { get }] as const;
    });
    const responses = Array.from(
        { length: components },
        (_, index) => [`R${String(index)}`, response(random.below(10))] as const,
    );

    return {
        openapi: '3.1.0',
        info: { title: 'T', version: '1' },
        paths: Object.fromEntries(paths),
        components: { responses: Object.fromEntries(responses) },
    };
}

/** The document that leaves after `document` is imported. */
async function returned(document: unknown): Promise<unknown> {
    const files = [{ path: 'api.json', text: JSON.stringify(document) }];
    const { data } = await importedWith(openapiFormat, 'sync', files);
    const codec = await openapiFormat.load();

    return codec.documentsOf(data)[0]?.document;
}

/** The documents in runs of a few, each with a budget of its own: a busy machine is not a failure. */
const RUNS = Array.from({ length: DOCUMENTS / PER_RUN }, (_, run) => run * PER_RUN);

describe('an OpenAPI that left Mandor', () => {
    it.each(RUNS)(
        'leaves the same again after another import, order included, from document %i',
        async (start) => {
            const different: number[] = [];

            for (let index = start; index < start + PER_RUN; index += 1) {
                const document = documentOf(seedOf(`common responses ${String(index)}`));
                const first = await returned(document);
                const second = await returned(first);

                if (JSON.stringify(second) !== JSON.stringify(first)) {
                    different.push(index);
                }
            }

            expect(different).toEqual([]);
        },
    );
});
