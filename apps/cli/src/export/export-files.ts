import { MAX_SCHEMA_BYTES } from '@mandor/graphql';
import {
    type FormatFile,
    type InteropFormat,
    type InteropScope,
    workspaceDataInScope,
} from '@mandor/interop-core';
import { keptBy, redactedDocument, type TagFilter, underTarget } from '@mandor/runner';
import { workspaceDataOf, type KeptItem } from '@mandor/store-fs';

import type { OneTarget } from '../address/one-target.js';
import { UsageError } from '../cli/usage-error.js';
import { writtenFormats } from '../import/app-imports.js';
import { APP_LABELS, APP_OF_KIND, type AppName } from '../repos/app-names.js';
import type { ExportOptions } from './export-options.js';
import { besideNamed, refuseNoPlace, refuseNoPlaceBeside, type NamedParts } from './named-parts.js';
import { tailorData } from './tailor-data.js';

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
>;

/** The formats with a place for the version of a document: the others have none to write it in. */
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

/** The collection a path is in: what comes before its first slash, which is how the tree names it. */
function collectionOf(path: string | null): string | undefined {
    return path?.split('/')[0];
}

/** What of the workspace the options name one by one. */
function namedOf({ connections, docs, envs }: ExportAsk): NamedParts {
    return { connection: connections, doc: docs, environment: envs };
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
            `${ask.format} has no place for a version: --doc-version works with ${[...VERSIONED].join(' and ')}.`,
        );
    }

    return format;
}

/**
 * The files an export writes for a place: the workspace as the app would export it, cut to what
 * the address and the tags name and tailored to the delivery, each document already redacted
 * while it is still data.
 */
export async function exportFiles(target: OneTarget, ask: ExportAsk): Promise<ExportFile[]> {
    const { found, path } = target;
    const format = formatOf(APP_OF_KIND[found.workspace.kind], ask);
    const scope: InteropScope = path === null ? 'workspace' : 'collection';
    const named = namedOf(ask);

    refuseNoPlaceBeside(format, scope, named);

    const codec = await format.load();
    const keep = keepOf(path, { include: ask.tags, exclude: ask.excludeTags });
    const data = await workspaceDataOf(found.repo.root, found.workspace.id, {
        schemaBytes: MAX_SCHEMA_BYTES,
        collection: collectionOf(path),
        keep,
    });
    const tailored = tailorData(workspaceDataInScope(data, scope, besideNamed(format, named)), {
        title: ask.title,
        version: ask.docVersion,
        named,
        without: ask.without,
    });

    refuseNoPlace(format, tailored, named);

    const documents: FormatFile[] =
        keep !== undefined && data.collections.length === 0 ? [] : codec.documentsOf(tailored);

    if (documents.length === 0) {
        throw new UsageError('Nothing to export: no request or message matches.');
    }

    // The command keeps no secret of its own, and the keychain of the app is not its to open.
    return documents.map((file) => ({
        path: file.path,
        text: codec.textOf(redactedDocument(file.document, [])),
    }));
}
