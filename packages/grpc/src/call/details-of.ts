import type { Root } from 'protobufjs';

import { GOOGLE_RPC } from '../contract/google/google-rpc.js';
import { parseFiles } from '../contract/parse-files.js';
import type { Contract } from '../contract/contract.js';
import { openAny } from '../json/decode-message.js';
import type { MetadataEntry } from '../metadata/metadata-entry.js';

type Detail = { type_url?: string; typeUrl?: string; value?: Uint8Array };

let standard: Root | undefined;

/**
 * The details of `grpc-status-details-bin`, each opened with the types of the contract or the
 * standard ones, or as its bytes. Bytes that are no `google.rpc.Status` give none.
 */
export function detailsOf(
    contract: Contract,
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
        const status = root.lookupType('google.rpc.Status').decode(bytes);

        const details = new Map<string, unknown>(Object.entries(status)).get('details');

        return (details ?? []) as Detail[];
    } catch {
        return [];
    }
}

/** A detail that does not open, whatever the reason, is shown as it came. */
function open(contract: Contract, root: Root, detail: Detail): unknown {
    const url = detail.typeUrl ?? detail.type_url ?? '';
    const bytes = detail.value ?? new Uint8Array();
    const raw = { '@type': url, value: Buffer.from(bytes).toString('base64') };

    try {
        return contract.openAny(url, bytes) ?? openAny(root, url, bytes) ?? raw;
    } catch {
        return raw;
    }
}
