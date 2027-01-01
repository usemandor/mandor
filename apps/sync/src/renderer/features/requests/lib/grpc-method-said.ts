/** What the button says of a method: its service and name, or the invitation to choose one. */
export function shortNameOf(method: string, none: string): string {
    if (method === '') {
        return none;
    }

    return method.slice(method.lastIndexOf('.') + 1);
}

/** The path of the method, said on hover; nothing while there is none. */
export function wholeNameOf(method: string): string | undefined {
    if (method === '') {
        return undefined;
    }

    return method;
}
