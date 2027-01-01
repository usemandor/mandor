import { documentYamlOf, type InteropCodec } from '@mandor/interop-core';

import { documentsOf } from './export/documents-of.js';
import { isWebSocket, isWebSocketOrStream, type IsConnection } from './import/is-connection.js';
import { readFiles } from './import/read-files.js';

function codecOf(isConnection: IsConnection): InteropCodec {
    return {
        read: (files) => readFiles(files, isConnection),
        documentsOf,
        textOf: documentYamlOf,
    };
}

/** Insomnia in the steps the pipeline takes. Only the formats of Insomnia load this module. */
export const insomniaCodec = codecOf(isWebSocket);

/** The same, for an app of connections: there an event stream enters as one. */
export const insomniaStreamsCodec = codecOf(isWebSocketOrStream);
