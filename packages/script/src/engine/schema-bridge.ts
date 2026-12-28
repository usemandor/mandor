import {
    compileSchema,
    type NamedSchemas,
    nestsTooDeep,
    resolvedSchema,
    type UncheckedModel,
    uncheckedReason,
    validateValue,
} from '@mandor/validate';
import type { QuickJSContext, QuickJSHandle } from 'quickjs-emscripten-core';

/** The name the guest finds the check of a JSON Schema under, before the script runs; the guest then hides it. */
export const HOST_SCHEMA = 'mandorSchemaCheck';

/** The issues of a value, and one for each model the schema calls that cannot be asked. */
function issuesOf(found: ReturnType<typeof validateValue>, unchecked: UncheckedModel[]): string[] {
    if (found === null) {
        return ['data could not be checked against the schema'];
    }

    return [
        ...found.map(({ path, message }) => `data${path} ${message}`),
        // An assertion nobody checked must not pass, and neither does a part of one.
        ...unchecked.map(
            (model) => `data was not checked against "${model.name}": ${uncheckedReason(model)}`,
        ),
    ];
}

/**
 * Checks a JSON value against a JSON Schema, both as text, and answers as text: each issue as
 * `data/path message`, the words Postman's `jsonSchema` prints, or why the schema cannot be read.
 * The checker must have loaded: the run loads it when the script names `jsonSchema`.
 */
export function schemaCheckOf(
    schemaText: string,
    dataText: string,
    models: NamedSchemas = new Map(),
): string {
    // The checker judges nothing that deep, and an assertion nobody checked must not pass.
    if (nestsTooDeep(dataText)) {
        return JSON.stringify({ issues: ['data nests too deep to be checked'] });
    }

    const { text, unchecked } = resolvedSchema(schemaText, models);
    const compiled = compileSchema(text);

    if (compiled.ok) {
        const found = validateValue(compiled.schema, JSON.parse(dataText));

        return JSON.stringify({ issues: issuesOf(found, unchecked) });
    }

    const unreadable =
        'waiting' in compiled ? 'the schema checker has not loaded' : compiled.message;

    return JSON.stringify({ unreadable });
}

/** Gives the guest `mandorSchemaCheck(schema, data)`: two texts in, one text out. */
export function addSchemaCheck(context: QuickJSContext, models?: NamedSchemas): void {
    const check = context.newFunction(HOST_SCHEMA, (schema, data?: QuickJSHandle) => {
        if (
            data === undefined ||
            context.typeof(schema) !== 'string' ||
            context.typeof(data) !== 'string'
        ) {
            return { error: context.newError('A schema check reads two texts') };
        }

        const answer = schemaCheckOf(context.getString(schema), context.getString(data), models);

        return context.newString(answer);
    });

    context.setProp(context.global, HOST_SCHEMA, check);
    check.dispose();
}
