/** The characters `encodeURIComponent` spares that AWS still wants encoded. */
const SPARED = /[!'()*]/g;

/** S3, and the services that are S3 under another name. */
const S3_SERVICES: ReadonlySet<string> = new Set([
    's3',
    's3-object-lambda',
    's3-outposts',
    's3express',
]);

/** Whether a service signs as S3 does: the object's name, and the hash of the payload said. */
export function signsAsS3(service: string): boolean {
    return S3_SERVICES.has(service);
}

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
 * The path of the canonical request. Every service but S3's signs it with its repeated slashes
 * as one, each segment as it travels, encoded once more and never decoded before: a `:` sent raw
 * is signed `%3A`, not `%253A`. S3 signs the object's name: the path as it is, each segment
 * decoded and encoded the AWS way. Dot segments are resolved by the url itself.
 */
export function canonicalPath(pathname: string, service: string): string {
    if (pathname === '') {
        return '/';
    }

    if (signsAsS3(service)) {
        return pathname.split('/').map(encodedName).join('/');
    }

    return pathname
        .replace(/\/{2,}/g, '/')
        .split('/')
        .map(awsEncode)
        .join('/');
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
