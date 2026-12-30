import {
    type AuthMapping,
    authNamed,
    type Degradation,
    type ImportResource,
    type InteropDocument,
    workspaceFingerprint,
} from '@mandor/interop-core';

/** The scheme that speaks for the whole workspace, by the name the document gives it. */
export type WorkspaceAuthChoice = { name: string; mapping: AuthMapping };

/**
 * The scheme most operations ask for, when at least half of them do; a tie goes to the one asked
 * first.
 */
function mostAskedOf(
    { operations }: InteropDocument,
    declared: readonly string[],
): string | undefined {
    const asked = operations.flatMap(({ http }) =>
        http === undefined ? [] : [http.security?.[0]],
    );
    const counts = new Map<string, number>();

    for (const name of asked) {
        if (name !== undefined && declared.includes(name)) {
            counts.set(name, (counts.get(name) ?? 0) + 1);
        }
    }

    const [most] = [...counts].sort(([, one], [, other]) => other - one);

    return most !== undefined && most[1] * 2 >= asked.length ? most[0] : undefined;
}

/**
 * One auth for the workspace, the level every request inherits from: the first scheme of the
 * security the document asks of everything, else the one most operations ask for. A scheme that
 * is only declared is nobody's credential.
 */
export function workspaceAuthOf(document: InteropDocument): WorkspaceAuthChoice | undefined {
    const declared = Object.keys(document.security);
    const root = document.defaultSecurity.find((each) => declared.includes(each));
    const name = root ?? mostAskedOf(document, declared);

    return name === undefined ? undefined : { name, mapping: authNamed(name, document.security) };
}

/**
 * The workspace file as an import writes it: its auth, owned by this document, or nothing when it
 * asks for none that Mandor holds. The fingerprint is over the auth alone, the same keys the
 * workspace is read back with.
 */
export function workspaceResourceOf(document: InteropDocument): ImportResource[] {
    const chosen = workspaceAuthOf(document);

    if (chosen === undefined || !('auth' in chosen.mapping)) {
        return [];
    }

    const fields = { auth: chosen.mapping.auth };

    return [
        {
            place: 'workspace',
            itemKind: null,
            route: '.',
            name: document.name,
            fields,
            origin: {
                kind: 'openapi',
                sourceId: document.sourceId,
                fingerprint: workspaceFingerprint(fields),
            },
            degradations: [],
        },
    ];
}

/** The document says it asks for an auth Mandor cannot hold: the person reads it, once. */
export function workspaceAuthNotesOf(document: InteropDocument): Degradation[] {
    const chosen = workspaceAuthOf(document);

    return chosen === undefined || !('reason' in chosen.mapping) ? [] : [chosen.mapping.reason];
}
