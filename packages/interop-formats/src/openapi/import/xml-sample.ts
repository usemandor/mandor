import { sample } from 'openapi-sampler';

import { followed } from '../document/followed.js';
import { asRecord, pointerOf, shortSchema } from '@mandor/interop-core';

/** The media types whose body is XML, parameters aside. */
const XML_TYPE = /^(application\/xml|text\/xml|[^;]*\+xml)$/iu;

export function isXmlType(contentType: string): boolean {
    return XML_TYPE.test(contentType.replace(/;.*$/u, '').trim());
}

/** The value the document gives, if any, and what a sample leaves out. */
type Wanted = { value?: unknown; skipReadOnly?: boolean; skipWriteOnly?: boolean };

/**
 * The XML a schema describes, its names, attributes, wrappers and prefixes read from `xml`; with
 * a value the document gives, that value written so. The schema goes as the document wrote it:
 * the name of the component it points at names the root. None where nothing says what to write.
 */
export function xmlSample(
    schema: Record<string, unknown>,
    document: Record<string, unknown>,
    { value, ...skip }: Wanted = {},
): string | undefined {
    if (Object.keys(schema).length === 0) {
        return undefined;
    }

    const described = value === undefined ? rooted(schema) : holding(schema, document, value);

    try {
        const cut = shortSchema(described, document) ?? { schema: described, root: document };
        const text = String(sample(cut.schema, { quiet: true, format: 'xml', ...skip }, cut.root));

        return text.trimEnd() || undefined;
    } catch {
        return undefined;
    }
}

/**
 * The schema with the value of the document as its own. A sampler follows a reference before it
 * reads any example beside it, so a reference goes as the model it names, under that name.
 */
function holding(
    schema: Record<string, unknown>,
    document: Record<string, unknown>,
    value: unknown,
): Record<string, unknown> {
    const reference = schema['$ref'];

    if (typeof reference !== 'string') {
        return { ...rooted(schema), example: value };
    }

    const model = followed(schema, document);
    const name = pointerOf(reference)?.at(-1);

    return { ...model, xml: { name, ...asRecord(model['xml']) }, example: value };
}

/** An object written in place has no name of its own: without one, its first property is the root. */
function rooted(schema: Record<string, unknown>): Record<string, unknown> {
    const xml = schema['xml'];
    const named = schema['$ref'] !== undefined || [schema['type']].flat().includes('array');

    if (named) {
        return schema;
    }

    return {
        type: 'object',
        ...schema,
        xml: { name: 'root', ...(typeof xml === 'object' ? xml : {}) },
    };
}
