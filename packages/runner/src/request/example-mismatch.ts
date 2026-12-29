import { compileSchema, namedRefsIn, type NamedSchemas } from '@mandor/validate';

import { judgedSchema } from '../named-model/judged-schema.js';
import type { ContractDifferences } from './contract-differences.js';
import { textContract } from './response-contract.js';

/** A value written beside the schema it is meant to meet, both as texts. */
export type ExampleTexts = { schema?: unknown; body?: unknown };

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
    { schema, body }: ExampleTexts,
    models: NamedSchemas,
): Promise<ContractDifferences | undefined> {
    if (!judgeable(schema) || !judgeable(body) || checksNothing(schema, models)) {
        return undefined;
    }

    const { result, differences, more } = await textContract(schema, body, models);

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
