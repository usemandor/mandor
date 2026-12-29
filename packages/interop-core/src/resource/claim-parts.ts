/**
 * A claim tells what an import wrote part by part, so that a person who edits one leaves the
 * others following their document. The claim of a level names no part: its settings and, after a
 * dot, its responses. That of a request or a connection names each one, `part=hash`, beside the
 * hash of all of it.
 */

/** The part of a claim that hashes all the import wrote: any edit at all moves it. */
export const CLAIM_WHOLE = 'all';

/** The parts a claim without names tells, in the order it writes them. */
const UNNAMED = ['settings', 'responses'];

/** The hash of each part a claim tells, by the name of the part. */
export function partsOfClaim(claim: string): Map<string, string> {
    const pairs = claim.includes('=')
        ? claim.split(';').map((pair) => pair.split('=') as [string, string])
        : claim.split('.').map((hash, index) => [UNNAMED[index] ?? '', hash] as [string, string]);

    return new Map(pairs.filter(([, hash]) => hash !== ''));
}

/** The claim that tells these parts. */
export function claimOfParts(parts: ReadonlyMap<string, string>): string {
    // A request has settings too: what makes a claim one without names is telling no whole.
    if (!parts.has(CLAIM_WHOLE) && UNNAMED.some((part) => parts.has(part))) {
        return UNNAMED.flatMap((part) => parts.get(part) ?? []).join('.');
    }

    return [...parts].map((pair) => pair.join('=')).join(';');
}

/** The hash of all a claim tells: a claim that names no whole is one itself. */
export function wholeClaimOf(claim: string): string {
    return partsOfClaim(claim).get(CLAIM_WHOLE) ?? claim;
}

/** The names of the parts two claims say differently, one a claim lacks too. */
export function idsApart(one: string, other: string): string[] {
    const left = partsOfClaim(one);
    const right = partsOfClaim(other);
    const ids = new Set([...left.keys(), ...right.keys()]);

    return [...ids].filter((id) => left.get(id) !== right.get(id));
}

/** `claim` with the named parts as `from` tells them. */
export function claimTaking(claim: string, from: string, ids: readonly string[]): string {
    const told = partsOfClaim(claim);
    const other = partsOfClaim(from);

    for (const id of ids) {
        const hash = other.get(id);

        if (hash === undefined) {
            told.delete(id);
        } else {
            told.set(id, hash);
        }
    }

    return claimOfParts(told);
}

/** Whether the document says something new of a part nobody edited. */
export function followsSomePart(claimed: string, held: string, brought: string): boolean {
    const edited = idsApart(claimed, held);

    return idsApart(claimed, brought).some((id) => !edited.includes(id));
}

/** The claim after a rewrite that is nobody's edit: each part nobody had edited moves with it. */
export function followedClaim(claimed: string, held: string, rewritten: string): string {
    // Written before a claim told its parts: the hash of the whole, which says if it was edited.
    if (!claimed.includes('=') && held.includes('=')) {
        return claimed === wholeClaimOf(held) ? rewritten : claimed;
    }

    const edited = idsApart(claimed, held);
    const moved = idsApart(claimed, rewritten).filter((id) => !edited.includes(id));

    return claimTaking(claimed, rewritten, moved);
}
