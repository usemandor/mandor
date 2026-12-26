import type { InteropCodec } from './interop-format.js';

/**
 * How the documents that go to a file are written: as JSON into a `.json` one, when the format
 * can be either, else as the format writes them.
 */
export function textOfPath(
    { textOf, jsonOf }: Pick<InteropCodec, 'textOf' | 'jsonOf'>,
    path: string | null,
): InteropCodec['textOf'] {
    return path?.toLowerCase().endsWith('.json') === true ? (jsonOf ?? textOf) : textOf;
}
