/** A status as two are compared: `4xx` and `4XX` are one. */
function codeOf(status: string): string {
    return status.trim().toUpperCase();
}

/** The codes a request does not take from above, with `status` set aside or taken back. */
export function withSetAside(
    codes: readonly string[] | undefined,
    status: string,
    off: boolean,
): string[] | undefined {
    const rest = (codes ?? []).filter((code) => codeOf(code) !== codeOf(status));
    const next = off ? [...rest, codeOf(status)] : rest;

    return next.length === 0 ? undefined : next;
}
