import { compileSchema, loadSchemaChecker } from '@mandor/validate';

import type { ContractDifferences } from './contract-differences.js';
import { textContract } from './response-contract.js';

/**
 * What a write says of what it wrote: the schemas that are none and the examples that do not meet
 * theirs. Nothing is refused: what was sent is saved as it came.
 */
export type WrittenWarnings = {
    schemaErrors?: { at: string; error: string }[];
    exampleMismatches?: ({ example: string } & ContractDifferences)[];
};

type Example = { name?: unknown; schema?: unknown; body?: unknown };

/** A schema worth judging: a text with something in it and no variable to fill it later. */
function judgeable(text: unknown): text is string {
    return typeof text === 'string' && text.trim() !== '' && !text.includes('{{');
}

/** Why a text is no schema; nothing when it is one. */
function schemaError(text: string): string | undefined {
    const compiled = compileSchema(text);

    return !compiled.ok && 'message' in compiled ? compiled.message : undefined;
}

function examplesOf(body: Record<string, unknown>): Example[] {
    const { examples } = body;

    return Array.isArray(examples) ? (examples as Example[]) : [];
}

function schemaErrorsOf(body: Record<string, unknown>): { at: string; error: string }[] {
    const written: [string, unknown][] = [
        ['/bodySchema', body['bodySchema']],
        ['/schema', body['schema']],
        ...examplesOf(body).map((each): [string, unknown] => [
            `/examples/${String(each.name)}/schema`,
            each.schema,
        ]),
    ];

    return written.flatMap(([at, text]) => {
        const error = judgeable(text) ? schemaError(text) : undefined;

        return error === undefined ? [] : [{ at, error }];
    });
}

/** The differences of an example that has a body its schema can judge. */
async function mismatchOf({ name, schema, body }: Example) {
    if (!judgeable(schema) || !judgeable(body) || schemaError(schema) !== undefined) {
        return [];
    }

    const { result, differences, more } = await textContract(schema, body);

    if (result !== 'differs' || differences === undefined) {
        return [];
    }

    return [{ example: String(name), differences, ...(more === undefined ? {} : { more }) }];
}

export async function writtenWarnings(body: Record<string, unknown>): Promise<WrittenWarnings> {
    await loadSchemaChecker();

    const schemaErrors = schemaErrorsOf(body);
    const mismatches = (await Promise.all(examplesOf(body).map(mismatchOf))).flat();

    return {
        ...(schemaErrors.length === 0 ? {} : { schemaErrors }),
        ...(mismatches.length === 0 ? {} : { exampleMismatches: mismatches }),
    };
}
