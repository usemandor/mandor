import type { InteropFormat } from '@mandor/interop-core';

import { insomniaFormat } from './insomnia-format.js';

/** Insomnia for the app that listens: what it reads as an event stream is a connection there. */
export const insomniaStreamsFormat: InteropFormat = {
    ...insomniaFormat,
    load: async () => (await import('./insomnia-codec.js')).insomniaStreamsCodec,
};
