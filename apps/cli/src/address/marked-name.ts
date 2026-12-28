/**
 * A name as `mandor ls` writes it: a request after its method, which tells the GET, the PATCH and
 * the DELETE of one path apart. A name that already opens with it is not told twice.
 */
export function markedName(name: string, mark: string | undefined): string {
    return mark === undefined || name.startsWith(`${mark} `) ? name : `${mark} ${name}`;
}
