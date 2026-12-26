import type { NetworkFor } from '../network/network-for.js';
import { answerRedactor } from '../secret/redact-message.js';
import { limitsOf, type ChainDeps } from './run-chain.js';
import type { ScriptSender } from './run-on-worker.js';
import { newScriptSender } from './script-send.js';

export type ChainSenderDeps = {
    /** How a `sendRequest` of a script reaches the network. */
    networkFor: NetworkFor;
    scripts: Pick<ChainDeps, 'runLimits'>;
};

/** Answers the `sendRequest` of the scripts of one chain, with the size of body that holds now. */
export function chainSenderOf({ networkFor, scripts }: ChainSenderDeps): ScriptSender {
    return newScriptSender({
        networkFor,
        // The secrets of this moment come out of every answer, a secret learnt half way too.
        hide: (text) => answerRedactor()(text),
        maxBytes: limitsOf(scripts).payloadBytes,
    });
}
