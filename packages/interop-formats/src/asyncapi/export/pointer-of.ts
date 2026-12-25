/** A name as one step of a JSON pointer: a `/` is said as `~1` and a `~` as `~0`. */
export function pointerOf(name: string): string {
    return name.replace(/~/gu, '~0').replace(/\//gu, '~1');
}
