/** A name CSS reads unquoted: words that each start like an identifier. */
const UNQUOTED =
    /^-?[A-Za-z_\u0080-\uFFFF][\w\u0080-\uFFFF-]*( +-?[A-Za-z_\u0080-\uFFFF][\w\u0080-\uFFFF-]*)*$/;

/**
 * A stored font as the `font-family` list it stands for. A name picked from the machine may be one
 * CSS cannot read unquoted, so it is quoted; a list written by hand, or a name that reads as it
 * is, goes as written.
 */
export function fontFamilyList(stored: string): string {
    const written = stored.trim();

    if (written === '' || UNQUOTED.test(written) || /[,'"]/.test(written)) {
        return written;
    }

    return quotedFamily(written);
}

/** One family name as CSS writes it, whatever characters it carries. */
export function quotedFamily(name: string): string {
    return `"${name.replaceAll('\\', '\\\\').replaceAll('"', '\\"')}"`;
}
