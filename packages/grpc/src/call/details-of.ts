import type { Root } from 'protobufjs';

import { GOOGLE_RPC } from '../contract/google/google-rpc.js';
import { parseFiles } from '../contract/parse-files.js';
import type { Contract } from '../contract/contract.js';
import { openAny } from '../json/decode-message.js';
import type { MetadataEntry } from '../metadata/metadata-entry.js';

/** An `Any` as the standard types read it. */
type Detail = { type_url: string; value: Uint8Array };

let standard: Root | undefined;

/**
 * The details of `grpc-status-details-bin`, each opened with the types of the contract or the
 * standard ones, or as its bytes. Bytes that are no `google.rpc.Status` give none.
 */
export function detailsOf(
    contract: Contract | undefined,
    trailers: readonly MetadataEntry[],
): readonly unknown[] {
    const carried = trailers.find(({ key }) => key === 'grpc-status-details-bin');

    if (carried === undefined) {
        return [];
    }

    standard ??= parseFiles(Object.entries(GOOGLE_RPC).map(([path, text]) => ({ path, text })));

    const root = standard;

    return entriesOfStatus(root, Buffer.from(carried.value, 'base64')).map((detail) =>
        open(contract, root, detail),
    );
}

function entriesOfStatus(root: Root, bytes: Buffer): readonly Detail[] {
    try {
        const type = root.lookupType('google.rpc.Status');
        const status = type.toObject(type.decode(bytes), { arrays: true, defaults: true });

        return status['details'] as Detail[];
    } catch {
        return [];
    }
}

/** A detail that does not open, whatever the reason, is shown as it came. */
function open(contract: Contract | undefined, root: Root, detail: Detail): unknown {
    const url = detail.type_url;
    const bytes = Buffer.from(detail.value);
    const raw = { '@type': url, value: bytes.toString('base64') };

    try {
        return contract?.openAny(url, bytes) ?? openAny(root, url, bytes) ?? raw;
    } catch {
        return raw;
    }
}
