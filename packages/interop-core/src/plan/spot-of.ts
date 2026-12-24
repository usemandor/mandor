/** Where a thing is in a workspace: its place and its route, which only one can hold. */
export function spotOf({ place, route }: { place: string; route: string }): string {
    return `${place}\n${route}`;
}
