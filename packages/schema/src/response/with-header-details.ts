import type { ResponseHeader } from './response-header.js';

/**
 * The headers of an answer that came, each with what was already said of the one of its name in
 * `held`: its description and its schema. An answer carries neither, so taking its headers as the
 * ones expected would otherwise erase what a person wrote of them.
 */
export function withHeaderDetails(
    headers: readonly ResponseHeader[],
    held: readonly ResponseHeader[] = [],
): ResponseHeader[] {
    const said = new Map(held.map((header) => [header.name.toLowerCase(), header]));

    return headers.map((header) => ({ ...said.get(header.name.toLowerCase()), ...header }));
}
