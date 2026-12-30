/** The host and the rest of a url, as it was written: names of variables stay readable. */
export type HostAndPath = { host: string; path: string };

const ABSOLUTE = /^[a-z][a-z0-9+.-]*:\/\/([^/?#]*)([^#]*)/iu;

/**
 * Splits without parsing: the parser of the runtime would write `{{id}}` back percent-encoded.
 * Whatever is no absolute url is all path.
 */
export function urlPartsOf(url: string): HostAndPath {
    const found = ABSOLUTE.exec(url);

    if (found === null) {
        return { host: '', path: url };
    }

    const [, authority = '', rest = ''] = found;

    return {
        host: authority.slice(authority.lastIndexOf('@') + 1),
        path: rest.startsWith('/') ? rest : `/${rest}`,
    };
}
