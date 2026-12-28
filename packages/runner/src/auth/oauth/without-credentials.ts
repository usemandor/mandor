/**
 * An address as it may be repeated back: without the user and the password written in it. One that
 * does not read may hold them with a slash inside, so there the `user:` up to its `@` goes too.
 */
export function withoutCredentials(address: string): string {
    const userInfo =
        URL.parse(address) === null ? /\/\/(?:[^/?#]*|[^/?#@]*:[^@]*)@/u : /\/\/[^/?#]*@/u;

    return address.replace(userInfo, '//');
}
