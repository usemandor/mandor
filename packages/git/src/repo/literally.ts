/** A file name as itself: a `[` or a `*` in it is no pattern, and `[a].md` is not `a.md`. */
export function literally(path: string): string {
    return `:(literal)${path}`;
}
