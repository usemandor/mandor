import { Metadata } from '@grpc/grpc-js';

import { wordsOfThrown } from '../words-of-thrown.js';
import { base64Bytes } from '../json/base64-bytes.js';

import type { MetadataEntry } from './metadata-entry.js';
import { MetadataError } from './metadata-error.js';

/** Written by gRPC itself, or refused by HTTP/2: a value of the person would not arrive. */
const RESERVED = new Set([
    'connection',
    'content-length',
    'content-type',
    'grpc-accept-encoding',
    'grpc-encoding',
    'grpc-timeout',
    'http2-settings',
    'keep-alive',
    'proxy-connection',
    'te',
    'transfer-encoding',
    'upgrade',
]);

export type OutgoingMetadata = {
    metadata: Metadata;
    /** gRPC writes `user-agent` itself, so the one of the person goes as a channel option. */
    userAgent: string | undefined;
};

export function toMetadata(entries: readonly MetadataEntry[] = []): OutgoingMetadata {
    const metadata = new Metadata();
    let userAgent: string | undefined;

    for (const { key, value } of entries) {
        const name = key.trim().toLowerCase();

        if (name === 'user-agent') {
            // Sent another way, and held to the same rules.
            addEntry(new Metadata(), name, value);
            userAgent = value;
            continue;
        }

        addEntry(metadata, name, value);
    }

    return { metadata, userAgent };
}

function addEntry(metadata: Metadata, name: string, value: string): void {
    if (RESERVED.has(name) || name.startsWith(':')) {
        throw new MetadataError(name, 'is written by gRPC itself');
    }

    const bytes = name.endsWith('-bin') ? base64Bytes(value) : value;

    if (bytes === undefined) {
        throw new MetadataError(name, 'needs its value in base64');
    }

    try {
        metadata.add(name, bytes);
    } catch (error) {
        throw new MetadataError(name, wordsOfThrown(error));
    }
}
