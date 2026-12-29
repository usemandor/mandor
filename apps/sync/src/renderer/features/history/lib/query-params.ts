/** The params a sent URL carried, decoded, in the order they went. */
export function queryParamsOf(url: string): [string, string][] {
    const hashless = url.split('#')[0] ?? '';
    const start = hashless.indexOf('?');

    if (start === -1) {
        return [];
    }

    // A '+' is shown as it went: reading it as a space would show something else.
    return [...new URLSearchParams(hashless.slice(start + 1).replaceAll('+', '%2B'))];
}
