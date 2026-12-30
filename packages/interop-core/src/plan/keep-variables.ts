import { exactJsonOf } from '../format/exact-json.js';
import { parsedSchema } from '../format/parsed-schema.js';
import { textOf } from '../import/resource-parts.js';
import { isRecord } from '../ir/is-record.js';
import { modelNodes } from '../json-schema/model-nodes.js';
import { asRecord } from '../json-schema/node-access.js';
import { openedBy } from '../json-schema/opened-schema.js';
import { CLAIM_WHOLE, claimOfParts, claimTaking, partsOfClaim } from '../resource/claim-parts.js';
import { hashedParts } from '../resource/content-parts.js';
import type { ExistingResource } from '../resource/existing-resource.js';
import type { ImportResource, StoodIn } from '../resource/import-resource.js';
import { writableExample } from '../workspace/writable-example.js';
import { holdsVariable, listOf } from '../workspace/variable-schema.js';
import { fingerprintOf } from './fingerprint-of.js';
import { spotOf } from './spot-of.js';
import {
    rowsKeepingVariables,
    textKeepingVariables,
    type Row,
    type Schema,
} from './variable-stand-ins.js';

type Fields = Readonly<Record<string, unknown>>;

type Reading = {
    brought: Fields;
    /** The places whose value the document does not show, which the import made up. */
    madeUp: ReadonlySet<string>;
    read: (schema: unknown) => Schema | undefined;
};

function rowsOf(value: unknown): Row[] {
    return listOf(value).filter(isRecord);
}

function lines(held: unknown, brought: unknown, { read }: Reading): unknown {
    return rowsKeepingVariables(rowsOf(held), rowsOf(brought), (row) => read(row['schema']));
}

/** The schema of one field of a form, its references still within reach. */
function fieldSchema(body: Schema | undefined, key: unknown): Schema | undefined {
    const property = asRecord(asRecord(body?.['properties'])[String(key)]);
    const said = isRecord(property['items']) ? property['items'] : property;

    return body === undefined ? undefined : { ...said, $defs: body['$defs'] };
}

function sentBody(held: unknown, brought: unknown, reading: Reading): unknown {
    const [mine, theirs] = [asRecord(held), asRecord(brought)];

    if (!holdsVariable(mine) || mine['type'] !== theirs['type']) {
        return brought;
    }

    if (reading.madeUp.has('body')) {
        return held;
    }

    const schema = reading.read(reading.brought['bodySchema']);
    const [text, written] = [mine['content'], theirs['content']];

    if (typeof text === 'string' && typeof written === 'string') {
        return { ...theirs, content: textKeepingVariables(text, written, schema) };
    }

    if (!Array.isArray(theirs['fields'])) {
        return brought;
    }

    const fields = rowsKeepingVariables(rowsOf(mine['fields']), rowsOf(theirs['fields']), (row) =>
        fieldSchema(schema, row['key']),
    );

    return { ...theirs, fields };
}

function answerKey({ status, name }: Row): string {
    return `${String(status)} ${String(name)}`;
}

/** The held answer one of the document is: by name; a made up one has none, so by what it answers. */
function heldAnswer(free: readonly Row[], brought: Row, madeUp: boolean): Row | undefined {
    const alike = (held: Row) =>
        held['status'] === brought['status'] && held['contentType'] === brought['contentType'];

    return (
        free.find((held) => answerKey(held) === answerKey(brought)) ??
        (madeUp ? free.find(alike) : undefined)
    );
}

function keptAnswer(held: Row, brought: Row, { madeUp, read }: Reading): Row {
    const [mine, theirs] = [textOf(held['body']), textOf(brought['body'])];

    if (!holdsVariable(mine)) {
        return brought;
    }

    if (madeUp.has(answerKey(brought))) {
        return { ...brought, name: held['name'], body: mine };
    }

    return { ...brought, body: textKeepingVariables(mine, theirs, read(brought['schema'])) };
}

/** An answer a document has no way to show at all: it writes neither its body nor its name. */
function isUnsayable({ body, schema }: Row, { read }: Reading): boolean {
    const text = textOf(body);

    return (
        holdsVariable(text) &&
        writableExample(exactJsonOf(text) ?? text, read(schema)) === undefined
    );
}

function answers(held: unknown, brought: unknown, reading: Reading): unknown {
    const mine = rowsOf(held);
    const free = new Set(mine);
    const written = rowsOf(brought).map((answer) => {
        const madeUp = reading.madeUp.has(answerKey(answer));
        const match = heldAnswer([...free], answer, madeUp);

        if (match === undefined) {
            return answer;
        }

        free.delete(match);

        return keptAnswer(match, answer, reading);
    });

    for (const lost of [...free].filter((each) => isUnsayable(each, reading))) {
        written.splice(mine.indexOf(lost), 0, lost);
    }

    return written;
}

type Keeper = (held: unknown, brought: unknown, reading: Reading) => unknown;

/** The fields of a request where a person writes a value that may hold a variable. */
const KEEPERS: Readonly<Partial<Record<string, Keeper>>> = {
    query: lines,
    headers: lines,
    pathParams: lines,
    body: sentBody,
    examples: answers,
};

/** The parts two contents say differently. */
function partsApart(one: Fields, other: Fields): string[] {
    const [left, right] = [hashedParts(one), hashedParts(other)];
    const ids = new Set([...left.keys(), ...right.keys()]);

    return [...ids].filter((id) => left.get(id) !== right.get(id));
}

function keptResource(
    resource: ImportResource,
    held: Fields,
    read: Reading['read'],
): ImportResource {
    const { name, fields, origin } = resource;
    const reading = { brought: fields, madeUp: new Set(resource.madeUp), read };
    const kept = Object.fromEntries(
        Object.entries(fields).map(([field, value]) => [
            field,
            KEEPERS[field]?.(held[field], value, reading) ?? value,
        ]),
    );
    const parts = partsApart({ name, ...fields }, { name, ...kept });

    if (parts.length === 0) {
        return resource;
    }

    const fingerprint = fingerprintOf({ name, ...kept });
    const said = origin.fingerprint ?? '';

    return {
        ...resource,
        fields: kept,
        origin: { ...origin, fingerprint },
        stood: { parts, said },
    };
}

/** The request the same document wrote before, which holds variables; OpenAPI says none. */
function heldOf(resource: ImportResource, current: ExistingResource | undefined) {
    const { place, origin } = resource;
    const same =
        current?.origin?.kind === origin.kind && current.origin.sourceId === origin.sourceId;

    return place === 'item' && origin.kind === 'openapi' && same && holdsVariable(current.fields)
        ? current.fields
        : undefined;
}

/** The schema texts of an import read with the models it calls, the arriving ones over the held. */
function schemaReader(
    resources: readonly ImportResource[],
    existing: Iterable<ExistingResource>,
): Reading['read'] {
    const models = [...existing, ...resources].flatMap(({ place, name, fields }) => {
        const schema = fields?.['schema'];

        return place === 'model' && typeof schema === 'string' ? [{ name, schema }] : [];
    });
    const opened = openedBy(modelNodes(models));

    return (text) => {
        const schema = typeof text === 'string' ? parsedSchema(text) : undefined;

        return schema === undefined ? undefined : opened(schema);
    };
}

/**
 * Each resource of an OpenAPI document with the variables the workspace holds where the document
 * only stands in for them, so reading a document back never takes one away.
 */
export function withVariablesKept(
    resources: readonly ImportResource[],
    standing: ReadonlyMap<string, ExistingResource>,
): readonly ImportResource[] {
    const read = schemaReader(resources, standing.values());

    return resources.map((resource) => {
        const held = heldOf(resource, standing.get(spotOf(resource)));

        return held === undefined ? resource : keptResource(resource, held, read);
    });
}

/**
 * The claim of an update of a person's request: a part they had changed, which the document only
 * stands in for, is claimed as before, and the whole as the document says it, so that the change
 * is still theirs the next time.
 */
export function claimKeepingStood(
    claim: string,
    { claimed, held }: { claimed: string; held: string },
    stood: StoodIn | undefined,
): string {
    const [was, is] = [partsOfClaim(claimed), partsOfClaim(held)];
    const edited = stood?.parts.filter((id) => was.get(id) !== is.get(id)) ?? [];

    if (stood === undefined || edited.length === 0) {
        return claim;
    }

    const whole = claimOfParts(new Map([[CLAIM_WHOLE, stood.said]]));

    return claimTaking(claimTaking(claim, claimed, edited), whole, [CLAIM_WHOLE]);
}
