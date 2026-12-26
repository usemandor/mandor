import { fingerprintOf } from '../plan/fingerprint-of.js';
import { connectionWrittenOf } from './connection-written.js';

/**
 * The fingerprint an import claims a connection with: every part its document says of it, read
 * the same way from the document and from the file it was written to. A part left out of it would
 * make an edit of that part pass for none, and the next import would write over what a person did.
 *
 * What a file always holds and a document may not say drops out while it is empty, so the same
 * connection reads the same in both: no address, no headers, and no environment.
 */
export function connectionClaimFingerprint(
    name: string,
    fields: Readonly<Record<string, unknown>>,
): string {
    const { url, headers, environmentId, ...written } = connectionWrittenOf(name, fields);

    return fingerprintOf({
        ...written,
        url: url === '' ? undefined : url,
        headers: headers?.length === 0 ? undefined : headers,
        environmentId: environmentId ?? undefined,
    });
}
