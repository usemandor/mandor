import { exampleType, type ResponseExample } from '@mandor/schema';
import { compileSchema, namedRefsIn, type NamedSchemas } from '@mandor/validate';

import { judgedSchema } from '../named-model/judged-schema.js';
import type { ContractDifferences } from './contract-differences.js';
import { textContract } from './schema-verdict.js';

/** A value written beside the schema it is meant to meet, both as texts. */
export type ExampleTexts = {
    schema?: unknown;
    body?: unknown;
    /** What an example of a response declares it is, which says whether its text is JSON. */
    contentType?: unknown;
    headers?: unknown;
};

/** The type an example declares, as written by whoever; empty when it declares none. */
function declaredBy({ contentType, headers }: ExampleTexts): string {
    return exampleType({
        contentType: typeof contentType === 'string' ? contentType : '',
        ...(Array.isArray(headers) && { headers: headers as ResponseExample['headers'] }),
    });
}

/** A schema or a value worth judging: a text with something in it and no variable to fill it later. */
export function judgeable(text: unknown): text is string {
    return typeof text === 'string' && text.trim() !== '' && !text.includes('{{');
}

/** Whether a schema cannot check a value, read whole with the models it calls. */
function checksNothing(schema: string, models: NamedSchemas): boolean {
    return 'message' in compileSchema(judgedSchema(schema, models).text);
}

/**
 * What an example does not meet of its schema; `undefined` when it meets it, when either is not
 * worth judging or when the schema can check nothing. The checker must be loaded.
 */
export async function exampleMismatch(
    example: ExampleTexts,
    models: NamedSchemas,
): Promise<ContractDifferences | undefined> {
    const { schema, body } = example;

    if (!judgeable(schema) || !judgeable(body) || checksNothing(schema, models)) {
        return undefined;
    }

    const declared = declaredBy(example);
    const { result, differences, more } = await textContract(schema, body, models, declared);

    if (result !== 'differs' || differences === undefined) {
        return undefined;
    }

    return { differences, ...(more === undefined ? {} : { more }) };
}

/** Whether a schema calls that model, by itself or through the models it calls. */
export function callsModel(schema: string, name: string, models: NamedSchemas): boolean {
    const called = new Set(namedRefsIn(schema));

    for (const each of called) {
        for (const next of namedRefsIn(models.get(each) ?? '')) {
            called.add(next);
        }
    }

    return called.has(name);
}
