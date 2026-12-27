/**
 * The summary an operation takes from the name of its request: none when the name only says the
 * route, which the document already does.
 */
export function summaryOfName(name: string, method: string, path: string): string | undefined {
    const route = [path, `${method} ${path}`].map((each) => each.toLowerCase());

    return route.includes(name.toLowerCase()) ? undefined : name;
}
