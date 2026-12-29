import {
    asRecord,
    type InteropDocument,
    recordAt,
    schemaComponents,
    TAG_SEPARATOR,
} from '@mandor/interop-core';

import { METHODS_SINCE_3_2 } from '../http-methods.js';
import { pathsOfDocument } from './document-paths.js';
import { dropSamples } from './drop-samples.js';
import { responseComponentsOf, withOwnStatus } from './shared-responses.js';
import { securityOfDocument } from './document-security.js';
import { withRootSecurity } from './root-security.js';
import { serversOfDocument } from './document-servers.js';
import { sharedModels } from './shared-models.js';
import type { Paths } from './schema-slots.js';

/** The version the document declares when the workspace says none: the format asks for one. */
export const DOCUMENT_VERSION = '1.0.0';

/** The version a document speaks when nothing in it needs a newer one. */
const BASE_VERSION = '3.1.0';

/** The version of a document that writes an operation 3.1 has no key for. */
const NEWEST_VERSION = '3.2.0';

/**
 * The intermediate model as the OpenAPI document it describes — the road in, travelled the other
 * way. It comes out as 3.1, and as 3.2 only when an operation it writes needs it (QUERY): changing
 * the version of every document would break whoever reads them with tools that stop at 3.1.
 * What the workspace never held is not invented: the sections it cannot name are simply not
 * written, and the paths are there even when they hold nothing — the one section 3.1 asks for.
 */
export function irToDocument(
    read: InteropDocument,
    givenNames?: readonly string[],
): Record<string, unknown> {
    const ir = withRootSecurity(read);
    const security = securityOfDocument(ir);
    const servers = serversOfDocument(ir.servers);
    const tags = tagsOf(ir);
    const hoist = schemaComponents(ir.models);
    const written = pathsOfDocument(ir, hoist.hoisted, givenNames);
    const shared = responseComponentsOf(ir.responses ?? [], hoist.hoisted, givenNames);
    const { paths, responses, schemas } = sharedWithResponses(written, shared, {
        components: hoist.components(),
        fixed: new Set((ir.models ?? []).map(({ name }) => name)),
    });
    const components = {
        ...emptyAside(withOwnStatus(responses, ir.responses ?? [], paths), 'responses'),
        ...emptyAside(schemas, 'schemas'),
        ...(security.securitySchemes !== undefined && {
            securitySchemes: security.securitySchemes,
        }),
    };

    const document = {
        openapi: versionOf(paths),
        info: {
            title: ir.name,
            ...(ir.description === undefined ? {} : { description: ir.description }),
            version: ir.version ?? DOCUMENT_VERSION,
        },
        ...(tags.length === 0 ? {} : { tags }),
        ...(servers.length === 0 ? {} : { servers }),
        ...(security.security === undefined ? {} : { security: security.security }),
        paths,
        ...emptyAside(components, 'components'),
        ...ir.extras,
    };

    dropSamples(document);

    return document;
}

/** A key no path has: every one starts with a slash. */
const ASIDE = 'components';

/**
 * The paths and the responses of the components, their repeated models shared between them all:
 * a response calls them as an operation does.
 */
function sharedWithResponses(
    paths: Paths,
    responses: Record<string, unknown>,
    { components, fixed }: { components: Record<string, unknown>; fixed: ReadonlySet<string> },
): { paths: Paths; responses: Record<string, unknown>; schemas: Record<string, unknown> } {
    const aside = { [ASIDE]: { shared: { responses } } };
    const found = sharedModels({ ...paths, ...aside }, components, fixed);
    const { [ASIDE]: moved, ...written } = found.paths;

    return {
        paths: written,
        responses: recordAt(asRecord(moved?.['shared']), 'responses'),
        schemas: found.schemas,
    };
}

/**
 * The version the paths ask for, judged on what was written and not on what was requested: an
 * operation the document left out does not change it.
 */
function versionOf(paths: Record<string, Record<string, unknown>>): string {
    const needsNewest = Object.values(paths).some((item) =>
        METHODS_SINCE_3_2.some((method) => method in item),
    );

    return needsNewest ? NEWEST_VERSION : BASE_VERSION;
}

/**
 * One tag per group some operation files under, named by its path, in the order of the groups and
 * with their doc. A group that only leads to others is listed when it has a doc to say.
 */
function tagsOf(ir: InteropDocument): Record<string, unknown>[] {
    const used = [...new Set(ir.operations.flatMap((operation) => operation.http?.tags ?? []))];

    return (ir.groups ?? []).flatMap(({ path, description }) => {
        const name = path.join(TAG_SEPARATOR);
        const leads = used.some((tag) => tag.startsWith(`${name}${TAG_SEPARATOR}`));

        if (!used.includes(name) && (description === undefined || !leads)) {
            return [];
        }

        return [{ name, ...(description === undefined ? {} : { description }) }];
    });
}

/** A section the model fills nobody enters: an absent key and an empty one read the same. */
function emptyAside(section: Record<string, unknown>, name: string): Record<string, unknown> {
    return Object.keys(section).length === 0 ? {} : { [name]: section };
}
