/** A `secret` key whose value is not `false`, plain or quoted, in a line of its own or in braces. */
const MARK = /(?:^|[\s{,])(["']?)secret\1[ \t]*:(?!\s*false(?![^\s,}\]#]))/im;

/**
 * Whether the text of an environment or of the globals marks a variable as secret. Read from the
 * text itself, because a file that does not read has no other way to say so: what it marks is
 * unknown beyond that, and so is which of its values must stay on this machine.
 */
export function marksASecret(text: string): boolean {
    return MARK.test(text);
}
