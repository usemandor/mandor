import { fingerprintOf } from '../plan/fingerprint-of.js';

/**
 * The claim of a level is told in two parts, so that a person who edits one leaves the other
 * following its document: its settings and, after a dot, the responses it declares. A level with
 * none of them is told by the first alone, as a claim written before there were responses is.
 */
export type ClaimPart = 'settings' | 'responses';

export const CLAIM_PARTS: readonly ClaimPart[] = ['settings', 'responses'];

type Told = Record<ClaimPart, string>;

function toldIn(claim: string): Told {
    const [settings = '', responses = ''] = claim.split('.');

    return { settings, responses };
}

function joined({ settings, responses }: Told): string {
    return responses === '' ? settings : `${settings}.${responses}`;
}

/** The claim of a level with these settings and these responses, undefined when it has none. */
export function levelClaimOf(settings: Record<string, unknown>, responses: unknown): string {
    return joined({
        settings: fingerprintOf(settings),
        responses: responses === undefined ? '' : fingerprintOf({ responses }),
    });
}

/** The parts two claims say differently. */
export function partsApart(one: string, other: string): ClaimPart[] {
    const left = toldIn(one);
    const right = toldIn(other);

    return CLAIM_PARTS.filter((part) => left[part] !== right[part]);
}

/** Whether the document says something new of a part nobody edited. */
export function followsSomePart(claimed: string, held: string, brought: string): boolean {
    const edited = partsApart(claimed, held);

    return partsApart(claimed, brought).some((part) => !edited.includes(part));
}

/** `claim` with the named parts as `from` tells them. */
export function claimTaking(claim: string, from: string, parts: readonly ClaimPart[]): string {
    const told = toldIn(claim);
    const other = toldIn(from);

    for (const part of parts) {
        told[part] = other[part];
    }

    return joined(told);
}

/** The claim after a rewrite that is nobody's edit: each part nobody had edited moves with it. */
export function followedClaim(claimed: string, held: string, rewritten: string): string {
    const edited = partsApart(claimed, held);
    const unedited = CLAIM_PARTS.filter((part) => !edited.includes(part));

    return claimTaking(claimed, rewritten, unedited);
}
