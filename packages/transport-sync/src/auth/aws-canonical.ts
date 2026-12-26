/** The characters `encodeURIComponent` spares that AWS still wants encoded. */
const SPARED = /[!'()*]/g;

/** The services that sign the object's name, not the path as it travels: S3 alone. */
const SIGNS_THE_NAME: ReadonlySet<string> = new Set(['s3']);

/** Text encoded as AWS signs it: every byte but `A-Z a-z 0-9 - _ . ~` as `%XX`, in upper case. */
export function awsEncode(text: string): string {
    return encodeURIComponent(text).replace(
        SPARED,
        (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
    );
}

/** A segment with a `%` that starts no byte, as `100%`, decodes to nothing: it stays as written. */
function decodedSegment(segment: string): string {
    try {
        return decodeURIComponent(segment);
    } catch {
        return segment;
    }
}

function encodedName(segment: string): string {
    return awsEncode(decodedSegment(segment));
}

/**
 * The path of the canonical request. Every service but S3 signs each segment as it travels,
 * encoded once more and never decoded before: a `:` sent raw is signed `%3A`, not `%253A`. S3
 * signs the segment decoded and encoded the AWS way.
 */
export function canonicalPath(pathname: string, service: string): string {
    if (pathname === '') {
        return '/';
    }

    const encoded = SIGNS_THE_NAME.has(service) ? encodedName : awsEncode;

    return pathname.split('/').map(encoded).join('/');
}

/** The query of the canonical request: every pair encoded, sorted by key and then by value. */
export function canonicalQuery(query: URLSearchParams): string {
    return [...query]
        .map(([key, value]) => [awsEncode(key), awsEncode(value)] as const)
        .sort(([keyA, valueA], [keyB, valueB]) =>
            keyA === keyB ? compare(valueA, valueB) : compare(keyA, keyB),
        )
        .map(([key, value]) => `${key}=${value}`)
        .join('&');
}

/** By code point, as AWS sorts: never by the locale. */
function compare(a: string, b: string): number {
    if (a === b) {
        return 0;
    }

    return a < b ? -1 : 1;
}
