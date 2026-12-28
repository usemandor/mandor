import type { AuthParts } from '@mandor/vars';

function isCookie([name]: [string, string]): boolean {
    return name.toLowerCase() === 'cookie';
}

/**
 * The headers of the request with the ones the auth produces beside them. The header written
 * by hand wins over the one the auth would add, whatever the case. Cookies ride one `Cookie`
 * header, every row the user wrote and the ones of an API key: HTTP/2 joins two of them with a
 * comma, and the server reads it as part of the first value.
 */
export function headersWithAuth(written: [string, string][], parts: AuthParts): [string, string][] {
    const writtenNames = new Set(written.map(([name]) => name.toLowerCase()));
    const authHeaders = parts.headers.filter(([name]) => !writtenNames.has(name.toLowerCase()));
    const authCookies = parts.cookies.map(([name, value]) => `${name}=${value}`);

    const rows = written.filter(isCookie);

    if (authCookies.length === 0 && rows.length < 2) {
        return [...written, ...authHeaders];
    }

    const cookies = [...rows.map(([, value]) => value), ...authCookies];

    return [
        ...written.filter((header) => !isCookie(header)),
        ['Cookie', cookies.filter((value) => value !== '').join('; ')],
        ...authHeaders,
    ];
}
