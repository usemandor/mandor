import { fingerprintOf } from '../plan/fingerprint-of.js';
import { claimOfParts, idsApart } from './claim-parts.js';

/**
 * The claim of a level is told in two parts, so that a person who edits one leaves the other
 * following its document: its settings and the responses it declares. A level with none of them
 * is told by the first alone, as a claim written before there were responses is.
 */
export type ClaimPart = 'settings' | 'responses';

export const CLAIM_PARTS: readonly ClaimPart[] = ['settings', 'responses'];

/** The claim of a level with these settings and these responses, undefined when it has none. */
export function levelClaimOf(settings: Record<string, unknown>, responses: unknown): string {
    const answers = responses === undefined ? '' : fingerprintOf({ responses });
    const told = new Map([['settings', fingerprintOf(settings)]]);

    return claimOfParts(answers === '' ? told : told.set('responses', answers));
}

/** The parts two claims of a level say differently. */
export function partsApart(one: string, other: string): ClaimPart[] {
    const apart = idsApart(one, other);

    return CLAIM_PARTS.filter((part) => apart.includes(part));
}
