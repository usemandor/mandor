import type { QuickJSContext } from 'quickjs-emscripten-core';

import type { Signer } from './signer.js';

/** The name the guest finds the signer under, before the script runs; the guest then hides it. */
export const HOST_CRYPTO = 'mandorCryptoHost';

/**
 * Gives the guest `mandorCryptoHost(request)`: one JSON text in, one out. What the signer throws,
 * QuickJS raises in the guest with its name and message.
 */
export function addCrypto(context: QuickJSContext, signer: Signer): void {
    const ask = context.newFunction(HOST_CRYPTO, (request) =>
        context.newString(signer.ask(context.getString(request))),
    );

    context.setProp(context.global, HOST_CRYPTO, ask);
    ask.dispose();
}
