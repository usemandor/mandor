import { effectiveItemKind, GRAPHQL_REQUEST_ITEM_KIND } from '@mandor/schema';
import { compileSchema, loadSchemaChecker, type UncheckedPattern } from '@mandor/validate';

import { type ContractDifferences, uncheckedOf } from './contract-differences.js';
import { textContract } from './response-contract.js';
import { type QueryError, type WrittenPlace, writtenQueryErrors } from './written-query.js';

/**
 * What a write says of what it wrote: the schemas that are none, the patterns no value will be
 * checked against, the examples that do not meet their schema and the query its saved schema
 * refuses. Nothing is refused: what was
 * sent is saved as it came.
 */
export type WrittenWarnings = {
    schemaErrors?: { at: string; error: string }[];
    uncheckedPatterns?: ({ at: string } & UncheckedPattern)[];
    exampleMismatches?: ({ example: string } & ContractDifferences)[];
    queryErrors?: QueryError[];
};

/** An item as it was written: its kind says what each of its fields holds. */
export type WrittenBody = { kind: string; body: Record<string, unknown> };

/** The kind is the one the item reads as: an old file kept a request of GraphQL as one of HTTP. */
function readAs({ kind, body }: WrittenBody): WrittenBody {
    return { kind: effectiveItemKind(kind, body), body };
}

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

/** The shape of the payload of a message; of a request of GraphQL the key is an id, no schema. */
function payloadSchema({ kind, body }: WrittenBody): [string, unknown][] {
    return kind === GRAPHQL_REQUEST_ITEM_KIND ? [] : [['/schema', body['schema']]];
}

/** Every schema a write holds that is worth judging, by where it is written. */
function writtenSchemas(item: WrittenBody): { at: string; text: string }[] {
    const { body } = item;
    const written: [string, unknown][] = [
        ['/bodySchema', body['bodySchema']],
        ...payloadSchema(item),
        ...examplesOf(body).map((each): [string, unknown] => [
            `/examples/${String(each.name)}/schema`,
            each.schema,
        ]),
    ];

    return written.flatMap(([at, text]) => (judgeable(text) ? [{ at, text }] : []));
}

function schemaErrorsOf(item: WrittenBody): { at: string; error: string }[] {
    return writtenSchemas(item).flatMap(({ at, text }) => {
        const error = schemaError(text);

        return error === undefined ? [] : [{ at, error }];
    });
}

function uncheckedPatternsOf(item: WrittenBody) {
    return writtenSchemas(item).flatMap(({ at, text }) =>
        (uncheckedOf(text).uncheckedPatterns ?? []).map((each) => ({ at, ...each })),
    );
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

export async function writtenWarnings(
    item: WrittenBody,
    place: WrittenPlace,
): Promise<WrittenWarnings> {
    await loadSchemaChecker();

    const read = readAs(item);
    const schemaErrors = schemaErrorsOf(read);
    const unchecked = uncheckedPatternsOf(read);
    const mismatches = (await Promise.all(examplesOf(item.body).map(mismatchOf))).flat();
    const queryErrors = await writtenQueryErrors(item.body, place);

    return {
        ...(schemaErrors.length === 0 ? {} : { schemaErrors }),
        ...(unchecked.length === 0 ? {} : { uncheckedPatterns: unchecked }),
        ...(mismatches.length === 0 ? {} : { exampleMismatches: mismatches }),
        ...(queryErrors.length === 0 ? {} : { queryErrors }),
    };
}
