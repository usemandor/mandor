import { answerRedactor } from '../../secret/redact-message.js';

/** Room for what a server says of a refusal: past it, a page of text helps nobody. */
const MAX_REASON = 300;

/**
 * What a server wrote back, as it may be shown: the secrets of the session hidden first, so none
 * is left in half, and then cut to a readable length without splitting a character.
 */
export function refusalText(text: string): string {
    return answerRedactor()(text)
        .slice(0, MAX_REASON)
        .replace(/[\uD800-\uDBFF]$/u, '');
}
