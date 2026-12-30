import type { Degradation, PartName } from '@mandor/interop-core';

/** The parts a note keeps, each after the request or connection they are of. */
export function keptNames(
    kept: NonNullable<Degradation['kept']>,
    word: (part: PartName) => string,
): string {
    return kept
        .map(({ name, parts }) => {
            const said = parts.map(word).join(', ');

            return name === undefined ? said : `${name}: ${said}`;
        })
        .join('; ');
}
