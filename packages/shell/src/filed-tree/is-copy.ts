/** A file that repeats the name of another: it is shown, and only its own path reaches it. */
export function isCopy(node: object): boolean {
    return 'duplicate' in node && node.duplicate === true;
}
