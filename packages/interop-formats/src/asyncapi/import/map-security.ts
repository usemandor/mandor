import { firstNameThat, type InteropSecurityScheme, isRecord } from '@mandor/interop-core';

import { stripParserNotes } from '../document/parser-notes.js';

type Schemes = Record<string, InteropSecurityScheme>;

/**
 * The security the document declares by name, and after it the schemes a server or an operation
 * writes in place, each once. The registry keeps `type` apart because it is what says which kind
 * of credential Mandor is being asked for; everything else rides as written.
 */
export function securitySchemesOf(raw: Record<string, unknown>): Schemes {
    const schemes: Schemes = {};

    for (const [name, value] of Object.entries(
        recordAt(recordAt(raw, 'components'), 'securitySchemes'),
    )) {
        const scheme = schemeOf(value);

        if (scheme !== undefined) {
            schemes[name] = scheme;
        }
    }

    for (const scheme of schemesInPlace(raw)) {
        if (nameOfScheme(scheme, schemes) === undefined) {
            // The type is the word a person knows it by.
            schemes[firstNameThat(scheme.type, (name) => !Object.hasOwn(schemes, name))] = scheme;
        }
    }

    return schemes;
}

/** What the servers and the operations of 3.x ask for in place. One of 2.x only names a scheme. */
function schemesInPlace(raw: Record<string, unknown>): InteropSecurityScheme[] {
    return ['servers', 'operations']
        .flatMap((kind) => Object.values(recordAt(raw, kind)))
        .flatMap((asking) => (isRecord(asking) ? asking['security'] : []))
        .flatMap((requirement) => schemeOf(requirement) ?? []);
}

function schemeOf(value: unknown): InteropSecurityScheme | undefined {
    const clean = stripParserNotes(value);

    if (!isRecord(clean)) {
        return undefined;
    }

    const { type, ...extras } = clean;

    if (typeof type !== 'string') {
        return undefined;
    }

    return { type, extras };
}

/**
 * The names a server or an operation asks for. Two shapes arrive here: 2.x requirements are
 * `{ name: scopes }` records, and 3.x requirements carry the scheme inline, so the name comes
 * from matching it against the registry. A scheme nobody declared keeps a derived name instead
 * of being dropped — it took someone effort to write it.
 */
export function securityNamesOf(
    requirements: unknown,
    schemes: Record<string, InteropSecurityScheme>,
): string[] {
    if (!Array.isArray(requirements)) {
        return [];
    }

    return requirements.flatMap((requirement, index) =>
        namesOfRequirement(requirement, schemes, index),
    );
}

function namesOfRequirement(
    requirement: unknown,
    schemes: Record<string, InteropSecurityScheme>,
    index: number,
): string[] {
    const anonymous = `anon-${String(index + 1)}`;

    if (requirement === null || typeof requirement !== 'object') {
        return [anonymous];
    }

    const entries = Object.entries(requirement);

    if (entries.length > 0 && entries.every(([, value]) => Array.isArray(value))) {
        return entries.map(([name]) => name);
    }

    const scheme = schemeOf(requirement);

    return [(scheme === undefined ? undefined : nameOfScheme(scheme, schemes)) ?? anonymous];
}

/** The name the registry holds a scheme by, whoever wrote it. */
function nameOfScheme(scheme: InteropSecurityScheme, schemes: Schemes): string | undefined {
    const written = JSON.stringify(scheme);

    return Object.keys(schemes).find((name) => JSON.stringify(schemes[name]) === written);
}

function recordAt(node: Record<string, unknown>, key: string): Record<string, unknown> {
    const value = node[key];

    return isRecord(value) ? value : {};
}
