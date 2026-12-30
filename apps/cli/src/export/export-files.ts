import { MAX_SCHEMA_BYTES } from '@mandor/graphql';
import { GIVEN_EXAMPLE_NAMES } from '@mandor/i18n/given-names';
import {
    type FormatFile,
    type InteropFormat,
    type InteropScope,
    textOfPath,
    type InteropCodec,
    namesOfTextUntilResolved,
    type WorkspaceData,
    withReachedModels,
    withReachedResponses,
    workspaceDataInScope,
} from '@mandor/interop-core';
import { keptBy, redactedDocument, type TagFilter, underTarget } from '@mandor/runner';
import { workspaceDataOf, type KeptItem } from '@mandor/store-fs';

import type { OneTarget } from '../address/one-target.js';
import { UsageError } from '../cli/usage-error.js';
import { writtenFormats } from '../import/app-imports.js';
import { APP_LABELS, APP_OF_KIND, type AppName } from '../repos/app-names.js';
import { connectionsLeftOut, type LeftConnections } from './connections-left.js';
import type { ExportOptions } from './export-options.js';
import { exportValues } from './export-values.js';
import { besideNamed, refuseNoPlace, refuseNoPlaceBeside, type NamedParts } from './named-parts.js';
import { tailorData } from './tailor-data.js';
import { type ShownVariables, variablesInExamples } from './variables-in-examples.js';

/** One file of what an export writes: where it goes under `--out`, and its text. */
export type ExportFile = { path: string; text: string };

/** The part of the options that says which format, which items and how the delivery is tailored. */
export type ExportAsk = Pick<
    ExportOptions,
    | 'format'
    | 'tags'
    | 'excludeTags'
    | 'title'
    | 'docVersion'
    | 'envs'
    | 'docs'
    | 'connections'
    | 'without'
    | 'variables'
    | 'out'
    | 'jsonDocument'
>;

export type Exported = {
    files: ExportFile[];
    /** The names `--variables resolve` left as written, for want of a value to write. */
    unwritten: string[];
    /** The names it left as written since each send makes their value anew, as `$uuid`. */
    generated: string[];
    /** The items whose JSON left as text, being JSON only with the variables that were kept. */
    asText: string[];
    /** The variables kept that the examples of the document show as `{{name}}`, and what shows them. */
    inExamples?: ShownVariables;
    /** The connections a collection did not take, for a document that has a place for them. */
    connectionsLeft?: LeftConnections | undefined;
    format: InteropFormat;
    /** What was written: the workspace as it was cut and tailored. */
    data: WorkspaceData;
};

/** The API documents: they alone have a place for a version, and say JSON as JSON. */
const VERSIONED: ReadonlySet<string> = new Set(['openapi', 'asyncapi']);

/**
 * Whether an item comes out: it is the target or under it, and the tags let it through. Null
 * when everything does, so the reader keeps the empty folders the app keeps too.
 */
function keepOf(path: string | null, filter: TagFilter): ((item: KeptItem) => boolean) | undefined {
    const tagged = filter.include.length > 0 || filter.exclude.length > 0;

    if (path === null && !tagged) {
        return undefined;
    }

    return (item) => (path === null || underTarget(item.path, path)) && keptBy(filter, item.tags);
}

/**
 * Whether a folder with nothing in it comes out: one under the target does, as it does from the
 * whole workspace. With tags it says no request matched, and the target itself empty is nothing.
 */
function keepEmptyOf(
    path: string | null,
    { include, exclude }: TagFilter,
): ((level: string) => boolean) | undefined {
    if (path === null || include.length > 0 || exclude.length > 0) {
        return undefined;
    }

    return (level) => level !== path && underTarget(level, path);
}

/** The collection a path is in: what comes before its first slash, which is how the tree names it. */
function collectionOf(path: string | null): string | undefined {
    return path?.split('/')[0];
}

/** What of the workspace the options name one by one. */
function namedOf({ connections, docs, envs }: ExportAsk): NamedParts {
    return { connection: connections, doc: docs, environment: envs };
}

/**
 * Part of a workspace takes the models and shared responses that part calls; the whole of it takes
 * every one.
 */
function withItsComponents(
    data: WorkspaceData,
    keep: ReturnType<typeof keepOf>,
    named: NamedParts,
): WorkspaceData {
    const whole = keep === undefined && Object.values(named).every((names) => names.length === 0);

    return whole ? data : withReachedModels(withReachedResponses(data));
}

/** The format the app writes under that id; one it does not, or one that cannot take the version asked, is an error of use. */
function formatOf(app: AppName, ask: ExportAsk): InteropFormat {
    const written = writtenFormats(app);
    const format = written.find(({ id }) => id === ask.format);

    if (format === undefined) {
        throw new UsageError(
            `Mandor ${APP_LABELS[app]} writes no "${ask.format}". It writes: ${written.map(({ id }) => id).join(', ')}.`,
        );
    }

    if (ask.docVersion !== null && !VERSIONED.has(format.id)) {
        throw new UsageError(
            `${ask.format} has no place for a version: only ${[...VERSIONED].join(' and ')} have one.`,
        );
    }

    return format;
}

/** How each document turns into text, and the name its file takes for it. */
function writingOf(codec: InteropCodec, { format, jsonDocument, out }: ExportAsk) {
    if (!jsonDocument) {
        return { textOf: textOfPath(codec, out), pathOf: (path: string) => path };
    }

    if (codec.jsonOf === undefined) {
        throw new UsageError(
            `${format} is not written as JSON on request: --json-document works with openapi and asyncapi.`,
        );
    }

    return { textOf: codec.jsonOf, pathOf: (path: string) => path.replace(/\.ya?ml$/u, '.json') };
}

/** What the variables an API document keeps left in it that its reader cannot fill in. */
function keptOf(
    { id }: InteropFormat,
    { variables }: ExportAsk,
    { data, documents }: { data: WorkspaceData; documents: readonly unknown[] },
): Pick<Exported, 'asText' | 'inExamples'> {
    if (variables !== 'keep' || !VERSIONED.has(id)) {
        return { asText: [] };
    }

    const inExamples = variablesInExamples(id, documents);
    const asText = namesOfTextUntilResolved(data);

    return inExamples === undefined ? { asText } : { asText, inExamples };
}

/**
 * The files an export writes for a place: the workspace as the app would export it, cut to what
 * the address and the tags name and tailored to the delivery, each document already redacted
 * while it is still data.
 */
export async function exportFiles(target: OneTarget, ask: ExportAsk): Promise<Exported> {
    const { found, path } = target;
    const format = formatOf(APP_OF_KIND[found.workspace.kind], ask);
    const scope: InteropScope = path === null ? 'workspace' : 'collection';
    const named = namedOf(ask);

    refuseNoPlaceBeside(format, scope, named);

    const codec = await format.load();
    const { textOf, pathOf } = writingOf(codec, ask);
    const filter = { include: ask.tags, exclude: ask.excludeTags };
    const keep = keepOf(path, filter);
    const data = await workspaceDataOf(found.repo.root, found.workspace.id, {
        schemaBytes: MAX_SCHEMA_BYTES,
        collection: collectionOf(path),
        keep,
        keepEmpty: keepEmptyOf(path, filter),
    });
    const values = exportValues(data, ask, found.workspace);
    const cut = tailorData(workspaceDataInScope(data, scope, besideNamed(format, named)), {
        title: ask.title,
        version: ask.docVersion,
        named,
        without: ask.without,
        written: values.written,
    });
    const tailored = withItsComponents(cut, keep, named);

    refuseNoPlace(format, tailored, named);

    const documents: FormatFile[] =
        keep !== undefined && data.collections.length === 0
            ? []
            : codec.documentsOf({ ...tailored, givenExampleNames: GIVEN_EXAMPLE_NAMES });

    if (documents.length === 0) {
        throw new UsageError('Nothing to export: no request or message matches.');
    }

    // The command keeps no secret of its own, and the keychain of the app is not its to open.
    const redacted = documents.map((file) => ({
        path: pathOf(file.path),
        document: redactedDocument(file.document, []),
    }));
    const files = redacted.map(({ path, document }) => ({ path, text: textOf(document) }));

    return {
        files,
        unwritten: values.unwritten(),
        generated: values.generated(),
        ...keptOf(format, ask, {
            data: tailored,
            documents: redacted.map(({ document }) => document),
        }),
        connectionsLeft: connectionsLeftOut({ format, scope, named: named.connection, data }),
        format,
        data: tailored,
    };
}
