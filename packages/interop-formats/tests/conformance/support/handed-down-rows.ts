import { cameDownFromALevel } from './change-tests.js';
import { row, type Answer, type LossRow } from './loss-path.js';

const EXAMPLES = 'collections[].…items[].body.examples';

/** A document with no responses for a level writes them on the requests that take them. */
const ON_REQUESTS: Answer = { filledIn: 'each request carries the responses it takes' };

export const HANDED_DOWN_ROWS: readonly LossRow[] = [
    row('collections[].…settings.responses', ON_REQUESTS),
    row(EXAMPLES, ON_REQUESTS, cameDownFromALevel),
];

/** For a request that already had answers of its own, after which the handed ones are written. */
export const HANDED_DOWN_BESIDE_OWN = row(`${EXAMPLES}[+]`, ON_REQUESTS, cameDownFromALevel);
