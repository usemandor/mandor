import { effectiveItemKind, GRAPHQL_REQUEST_ITEM_KIND } from '@mandor/schema';
import {
    compileSchema,
    loadSchemaChecker,
    namedRefsIn,
    type NamedSchemas,
    type OwnFindings,
    ownJudge,
    type UncheckedPattern,
    uncheckedReason,
} from '@mandor/validate';

import { calledModels } from '../named-model/called-models.js';
import { judgedSchema } from '../named-model/judged-schema.js';
import { type ContractDifferences, uncheckedOf } from './contract-differences.js';
import { textContract } from './response-contract.js';
import { type QueryError, type WrittenPlace, writtenQueryErrors } from './written-query.js';

/**
 * What a write says of what it wrote: the schemas that are none, the models they call that are
 * not there or cannot judge them, the patterns no value will be checked against, the examples that
 * do not meet their schema and the query its saved schema refuses. Each schema answers only for
 * what it writes itself. Nothing is refused: what was sent is saved as it came.
 */
export type WrittenWarnings = {
    schemaErrors?: { at: string; error: string }[];
    uncheckedPatterns?: ({ at: string } & UncheckedPattern)[];
    /** `similar` is a model there is whose name is close to the one written. */
    missingModels?: { at: string; name: string; similar?: string }[];
    /** The models that are there and nothing was judged by. */
    uncheckedModels?: { at: string; name: string; reason: string }[];
    exampleMismatches?: ({ example: string } & ContractDifferences)[];
    queryErrors?: QueryError[];
};

/** What is wrong with schemas as written, whatever holds them. */
export type SchemaWarnings = Pick<
    WrittenWarnings,
    'schemaErrors' | 'uncheckedPatterns' | 'missingModels' | 'uncheckedModels'
>;

/** An item, or what a collection or folder writes, as written: its kind says what each field holds. */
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

/** The keys that hold examples: a request's own, and the responses of a collection or folder. */
const EXAMPLE_KEYS = ['examples', 'responses'];

function examplesOf(body: Record<string, unknown>): { at: string; example: Example }[] {
    return EXAMPLE_KEYS.flatMap((key) => {
        const list = body[key];

        return (Array.isArray(list) ? (list as Example[]) : []).map((example) => ({
            at: `/${key}/${String(example.name)}`,
            example,
        }));
    });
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
        ...examplesOf(body).map(({ at, example }): [string, unknown] => [
            `${at}/schema`,
            example.schema,
        ]),
    ];

    return written.flatMap(([at, text]) => (judgeable(text) ? [{ at, text }] : []));
}

type Written = { at: string; text: string; name?: string };

/** The models the schemas of an item call by name, once each, in the order of the alphabet. */
export function modelsCalledBy(item: WrittenBody): string[] {
    const names = writtenSchemas(readAs(item)).flatMap(({ text }) => namedRefsIn(text));

    return [...new Set(names)].toSorted((one, other) => one.localeCompare(other));
}

type Judged = { at: string; finding: OwnFindings; patterns: UncheckedPattern[] };

function schemaErrorsOf(judged: readonly Judged[]) {
    return judged.flatMap(({ at, finding: { error } }) =>
        error === undefined ? [] : [{ at, error }],
    );
}

function uncheckedPatternsOf(judged: readonly Judged[]) {
    return judged.flatMap(({ at, patterns }) => patterns.map((each) => ({ at, ...each })));
}

function modelWarningsOf(judged: readonly Judged[]) {
    const skipped = judged.flatMap(({ at, finding }) =>
        finding.unchecked.map((model) => ({ at, model })),
    );
    const missing = skipped.filter(({ model }) => model.why === 'missing');
    const unread = skipped.filter(({ model }) => model.why !== 'missing');

    return {
        missingModels: missing.map(({ at, model }) => ({ at, name: model.name })),
        uncheckedModels: unread.map(({ at, model }) => ({
            at,
            name: model.name,
            reason: uncheckedReason(model),
        })),
    };
}

/** Whether a schema cannot check a value, read whole with the models it calls. */
function checksNothing(schema: string, models: NamedSchemas): boolean {
    return 'message' in compileSchema(judgedSchema(schema, models).text);
}

/** The differences of an example that has a body its schema can judge. */
async function mismatchOf({ name, schema, body }: Example, models: NamedSchemas) {
    if (!judgeable(schema) || !judgeable(body)) {
        return [];
    }

    if (checksNothing(schema, models)) {
        return [];
    }

    const { result, differences, more } = await textContract(schema, body, models);

    if (result !== 'differs' || differences === undefined) {
        return [];
    }

    return [{ example: String(name), differences, ...(more === undefined ? {} : { more }) }];
}

/** Without the lists that are empty: a write with nothing to say says nothing. */
function told(warnings: Required<WrittenWarnings> | Required<SchemaWarnings>): WrittenWarnings {
    return Object.fromEntries(Object.entries(warnings).filter(([, found]) => found.length > 0));
}

function schemaWarningsOf(written: readonly Written[], models: NamedSchemas) {
    const judge = ownJudge(models);
    const judged = written.map((each) => ({
        at: each.at,
        finding: judge(each),
        patterns: uncheckedOf(each.text).uncheckedPatterns ?? [],
    }));

    return {
        schemaErrors: schemaErrorsOf(judged),
        uncheckedPatterns: uncheckedPatternsOf(judged),
        ...modelWarningsOf(judged),
    };
}

/** What to say of the schemas of models that were written, each by the name of its model. */
export async function writtenSchemaWarnings(
    { root, workspaceId }: Pick<WrittenPlace, 'root' | 'workspaceId'>,
    written: readonly { name: string; schema: string }[],
): Promise<SchemaWarnings> {
    await loadSchemaChecker();

    const judged = written.flatMap(({ name, schema }) =>
        judgeable(schema) ? [{ at: `/${name}/schema`, text: schema, name }] : [],
    );
    const texts = judged.map(({ text }) => text);

    return told(schemaWarningsOf(judged, await calledModels(root, workspaceId, texts)));
}

export async function writtenWarnings(
    item: WrittenBody,
    place: WrittenPlace,
): Promise<WrittenWarnings> {
    await loadSchemaChecker();

    const written = writtenSchemas(readAs(item));
    const texts = written.map(({ text }) => text);
    const models = await calledModels(place.root, place.workspaceId, texts);
    const mismatches = await Promise.all(
        examplesOf(item.body).map(({ example }) => mismatchOf(example, models)),
    );

    return told({
        ...schemaWarningsOf(written, models),
        exampleMismatches: mismatches.flat(),
        queryErrors: await writtenQueryErrors(item.body, place),
    });
}
