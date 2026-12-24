import { slugFor } from '../import/claim-route.js';

/** What the name of one file may weigh on disk, its number and its extension included. */
const NAME_BYTES = 255;

/** The device names Windows keeps for itself, whatever extension follows them. */
const RESERVED = /^(?:con|prn|aux|nul|com\d|lpt\d)$/u;

const BYTES = new TextEncoder();

/** What a list of taken names has been asked: folded once each, and where each name got to. */
type Claims = { folded: Set<string>; read: number; next: Map<string, number> };

const CLAIMS = new WeakMap<readonly string[], Claims>();

/**
 * The name a file or a directory takes on disk, free of the ones already taken in its directory,
 * and taken from then on. `extension` is what the caller writes after it: the two together fit in
 * a name. Two names that differ by case still differ, and none is a device of Windows.
 */
export function claimStem(name: string, taken: string[], fallback: string, extension = ''): string {
    const claims = claimsOf(taken);
    const base = slugFor(name, [], fallback);
    const room = NAME_BYTES - BYTES.encode(extension).length;
    let counter = claims.next.get(base) ?? 1;
    let stem = numbered(base, counter, room);

    while (RESERVED.test(stem) || claims.folded.has(foldOf(stem))) {
        counter += 1;
        stem = numbered(base, counter, room);
    }

    claims.next.set(base, counter);
    taken.push(stem);

    return stem;
}

/** Thousands of names in one directory are read once each, not again for every new one. */
function claimsOf(taken: readonly string[]): Claims {
    const claims = CLAIMS.get(taken) ?? { folded: new Set(), read: 0, next: new Map() };

    for (const name of taken.slice(claims.read)) {
        claims.folded.add(foldOf(name));
    }

    claims.read = taken.length;
    CLAIMS.set(taken, claims);

    return claims;
}

/** The way a disk that ignores case compares two names: `σ` and `ς` are one there. */
function foldOf(name: string): string {
    return name.toUpperCase();
}

function numbered(base: string, counter: number, room: number): string {
    const suffix = counter === 1 ? '' : `-${String(counter)}`;

    return `${cut(base, room - suffix.length)}${suffix}`;
}

/** The longest start of the name that fits the bytes, never cutting a letter in two. */
function cut(name: string, budget: number): string {
    let used = 0;
    let kept = '';

    for (const letter of name) {
        used += BYTES.encode(letter).length;

        if (used > budget) {
            return kept.replace(/-+$/u, '');
        }

        kept += letter;
    }

    return kept;
}
