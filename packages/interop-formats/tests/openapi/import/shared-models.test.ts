import { describe, expect, it } from 'vitest';

import { documentToInterop } from '../../../src/openapi/import/document-to-interop.js';
import { layeredDocument } from '../support/layered-document.js';

async function bodyOf(text: string): Promise<{ value: unknown; length: number }> {
    const [operation] = (await documentToInterop(text)).operations;
    const value = operation?.http?.requestBody?.value ?? '';

    return { value: JSON.parse(value) as unknown, length: value.length };
}

/** What a sample of the layers is where every way down is written. */
function written(layers: number): unknown {
    return layers === 1
        ? { id: 'string' }
        : { left: written(layers - 1), right: written(layers - 1) };
}

describe('the sample of models that share other models', () => {
    it('writes every way down while the sample stays short', async () => {
        const { value } = await bodyOf(layeredDocument(4));

        expect(value).toEqual(written(4));
    });

    it.each([13, 23])('stays short over %i layers', async (layers) => {
        const { value, length } = await bodyOf(layeredDocument(layers));

        expect(length).toBeLessThan(20_000);
        expect(value).toMatchObject({ left: { left: { left: {} } }, right: {} });
    });

    it('keeps what each model requires where that stays short', async () => {
        const { value, length } = await bodyOf(layeredDocument(23, true));

        expect(length).toBeLessThan(40_000);
        expect(value).toMatchObject({ left: { left: {}, right: {} }, right: {} });
    });

    it('writes the schema of an answer that cannot keep its names without unrolling it', async () => {
        const document = JSON.parse(layeredDocument(23)) as Record<string, never>;
        const text = JSON.stringify({ ...document, openapi: '3.1.0' }).replace(
            '"Layer0":{',
            '"Layer0":{"$defs":{"Own":{"type":"string"}},',
        );
        const [operation] = (await documentToInterop(text)).operations;
        const [answer] = operation?.http?.responses ?? [];

        expect(answer?.schema?.length).toBeLessThan(500_000);
    });
});
