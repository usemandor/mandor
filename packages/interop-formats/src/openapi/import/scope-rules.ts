import {
    degradation,
    type Degradation,
    filledInNotes,
    type ImportResource,
    type InteropDocument,
    type InteropScope,
    type InteropServer,
} from '@mandor/interop-core';
import type { AuthConfig } from '@mandor/schema';

import { environmentResourcesOf } from './environment-resources.js';
import { workspaceAuthNotesOf, workspaceAuthOf, workspaceResourceOf } from './workspace-auth.js';

/** What the import leans on above the requests, which only the workspace has. */
type ScopeRules = {
    /** What the url of every request starts with, before its path. */
    base: (document: InteropDocument) => string;
    /** What it starts with for a request whose operation has servers of its own. */
    ownBase: (server: InteropServer) => string;
    /** The scheme the requests inherit, by name; without a workspace file each keeps its own. */
    inheritedScheme: (document: InteropDocument) => string | undefined;
    /**
     * The auth of an operation that asks for no credential: it says none where something above
     * it would lend one.
     */
    publicAuth: (document: InteropDocument) => AuthConfig | undefined;
    /** What the import makes above the collection for its requests to lean on. */
    above: (document: InteropDocument) => ImportResource[];
    /** What the person has to know of it, said once for the whole document. */
    notes: (document: InteropDocument) => Degradation[];
    /** The scope this document comes in by where it already leans on the workspace it goes into. */
    leansAs: InteropScope | undefined;
};

/** A server address as a person would type it: each `{name}` takes the value the server defaults it to. */
function literalUrlOf(server: InteropServer): string {
    return server.url
        .replace(
            /\{([^{}]+)\}/gu,
            (_match, name: string) => server.variables[name]?.default ?? `{{${name}}}`,
        )
        .replace(/\/+$/u, '');
}

/** The url a request was written with, kept by a server Mandor wrote, else the address said. */
function writtenUrlOf(server: InteropServer): string {
    const written = server.extras['x-mandor-url'];

    return typeof written === 'string' ? written : literalUrlOf(server);
}

/** The address of the first server the document lists, or none when it names no server. */
function firstServerOf(document: InteropDocument): string {
    const [first] = document.servers;

    return first === undefined ? '' : literalUrlOf(first);
}

const NO_AUTH: AuthConfig = { type: 'none' };

function noServerNotesOf({ servers }: InteropDocument): Degradation[] {
    return servers.length === 0 ? [degradation('noServer')] : [];
}

/**
 * The requests of a collection know one address: the others the document names are told, and so are
 * the values it was written with.
 */
function firstServerNotesOf(document: InteropDocument): Degradation[] {
    const { length } = document.servers;
    const values = { servers: String(length), address: firstServerOf(document) };
    const others = length > 1 ? [degradation('onlyFirstServer', values)] : [];

    return [...others, ...document.servers.slice(0, 1).flatMap(filledInNotes)];
}

/**
 * The workspace has an environment for the servers and a file for the auth, so a request leans on
 * `{{baseUrl}}` and on the scheme the workspace carries. A collection goes where the person already
 * has an environment of their own, whose `baseUrl` would be another: its requests carry the address
 * of the first server and the auth they ask for — unless what stands there of this same document
 * leans on the workspace already.
 */
const SCOPE_RULES: Readonly<Record<InteropScope, ScopeRules>> = {
    workspace: {
        base: () => '{{baseUrl}}',
        ownBase: writtenUrlOf,
        inheritedScheme: (document) => workspaceAuthOf(document)?.name,
        publicAuth: (document) => (workspaceResourceOf(document).length > 0 ? NO_AUTH : undefined),
        above: (document) => [
            ...workspaceResourceOf(document),
            ...environmentResourcesOf(document),
        ],
        notes: (document) => [...workspaceAuthNotesOf(document), ...noServerNotesOf(document)],
        leansAs: undefined,
    },
    collection: {
        base: firstServerOf,
        ownBase: literalUrlOf,
        inheritedScheme: () => undefined,
        // The workspace it goes into is another, so any credential the document talks about says so.
        publicAuth: ({ security }) => (Object.keys(security).length > 0 ? NO_AUTH : undefined),
        above: () => [],
        notes: (document) => [...noServerNotesOf(document), ...firstServerNotesOf(document)],
        leansAs: 'workspace',
    },
};

/** What an import of this scope leans on above the requests. */
export function scopeRulesOf(scope: InteropScope): ScopeRules {
    return SCOPE_RULES[scope];
}
