import { typedUrlText } from '@mandor/schema';
import { encodePathValue, mapPathPlaceholders } from '@mandor/vars';

/**
 * Puts the value of each `:name` of the path of the url, encoded to sit inside one segment, or as
 * typed with `encode` off. The first row of a name wins. A `:name` with no row or no value goes as
 * written, since some servers spell a path that way.
 */
export function fillPathParams(
    url: string,
    rows: readonly [string, string][],
    { encode = true }: { encode?: boolean | undefined } = {},
): string {
    const write = encode ? encodePathValue : typedUrlText;

    return mapPathPlaceholders(url, (name, placeholder) => {
        const value = rows.find(([key]) => key === name)?.[1];

        return value === undefined || value === '' ? placeholder : write(value);
    });
}
