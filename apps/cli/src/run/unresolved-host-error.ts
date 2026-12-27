/** A send stopped before it went out: the host of its url still holds a variable. */
export class UnresolvedHostError extends Error {
    override name = 'UnresolvedHostError';
}
