import { HTTP_STATUS_PHRASES } from '@mandor/schema';

/** What the class of a code says, for a range and for a code with no phrase of its own. */
const CLASSES: Readonly<Record<string, string>> = {
    '1': 'Informational',
    '2': 'Success',
    '3': 'Redirection',
    '4': 'Client error',
    '5': 'Server error',
};

/** What the key of a response says: a code, a range as `2XX`, or `default`. */
export function phraseOfStatus(key: string): string {
    return HTTP_STATUS_PHRASES[key] ?? CLASSES[key.charAt(0)] ?? 'Any other response';
}
