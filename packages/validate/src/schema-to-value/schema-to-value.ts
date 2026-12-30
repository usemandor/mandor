import { generateSync, type JsonSchema } from 'json-schema-faker';
import { parse, type ParseError } from 'jsonc-parser';

import { compileSchema } from '../compile-schema/compile-schema.js';
import { loopsInPlace } from '../compile-schema/self-reference.js';
import { pointReferences } from '../schema-resources/pointer-references.js';
import { isRecord } from '../validate-value/schema-issue.js';
import { validateValue } from '../validate-value/validate-value.js';

import { fixedForGeneration } from './fixup.js';
import { numberMet } from './number-met.js';
import { onlyOneMet } from './one-of.js';
import { withoutCuts } from './prune-cuts.js';
import { mulberry32 } from './random.js';
import { deepestLevel, forcesTooMuch } from './sample-bounds.js';
import { refersToItself } from './self-referring.js';

/** The knobs of one generation: a seed asks the same schema for the same body again. */
export type SchemaToValueOptions = { seed?: number };

/**
 * The body the schema asks for, written as JSON. The counterpart of `schemaFromValue`: where
 * that one reads a body and writes its shape, this one reads a shape and writes a body that
 * meets it. The randomness is real — the same schema draws a different body each time — and a
 * seed tames it, so a test can ask for the body it saw before.
 *
 * The intelligence of the generation is the coverage of the standard's keywords, and nothing
 * else: what the schema says with `format`, `pattern`, `enum` or `examples` is honored, and
 * nothing is guessed from the names of the properties. A keyword the engine never heard of
 * falls to the type it sits on, never to an error; a schema that cannot be read at all, or whose
 * floors multiply past what a sample can hold, or that applies itself to the same value without
 * end, generates an empty object to edit by hand. Where a schema that refers to itself was cut,
 * the cut is taken out once the checker is loaded: see `withoutCuts`.
 */
export function schemaToValue(schema: string, options?: SchemaToValueOptions): string {
    const errors: ParseError[] = [];
    const read: unknown = parse(schema, errors, { allowTrailingComma: true });

    if (errors.length > 0 || read === undefined || typeof read !== 'object' || read === null) {
        return '{}';
    }

    // The engine follows a schema that applies itself in place until memory runs out.
    if (isRecord(read) && loopsInPlace(read)) {
        return '{}';
    }

    // The engine follows pointers from the top only, and the copy it reads says them all so.
    pointReferences(read);

    if (forcesTooMuch(read)) {
        return '{}';
    }

    const seed = options?.seed ?? Math.floor(Math.random() * 2 ** 31);

    const drawn = cutOut(schema, generate(read, seed), refersToItself(read));

    return JSON.stringify(
        onlyOneMet(read, drawn, (part) => generate(part, seed)),
        null,
        2,
    );
}

/** Judged by the same reading that marks the body in its editor. */
function cutOut(schema: string, drawn: unknown, recursive: boolean): unknown {
    const compiled = compileSchema(schema);

    if (!compiled.ok) {
        return drawn;
    }

    return withoutCuts(
        drawn,
        (value) => (validateValue(compiled.schema, value) ?? []).map((issue) => issue.path),
        recursive,
    );
}

function generate(schema: object, seed: number): unknown {
    const rng = mulberry32(seed);
    const maxDepth = deepestLevel(schema);

    try {
        return generateSync(fixedForGeneration(schema, rng) as JsonSchema, {
            failOnInvalidTypes: false,
            ...(maxDepth === undefined ? {} : { maxDepth }),
            optionalsProbability: 1,
            outputTransform: (value, part) =>
                isRecord(part) ? numberMet(value, part, rng) : value,
            seed,
            useDefaultValue: true,
            useExamplesValue: true,
        });
    } catch {
        // A schema the engine cannot answer — a ref that resolves nowhere, a type it never
        // heard of — is not a reason to fail the click: an empty body to edit answers instead.
        return {};
    }
}
