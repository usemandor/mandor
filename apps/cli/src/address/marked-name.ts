/**
 * A name as `mandor ls` writes it: a request after its method, which tells the GET, the PATCH and
 * the DELETE of one path apart. A name that already opens with it is not told twice.
 */
export function markedName(name: string, mark: string | undefined): string {
    return mark === undefined || name.startsWith(`${mark} `) ? name : `${mark} ${name}`;
}

/** A node written by its names from the top down, its method before its own. */
export function markedPath(path: readonly string[], mark: string | undefined): string {
    return path
        .map((name, at) => markedName(name, at === path.length - 1 ? mark : undefined))
        .join('/');
}
