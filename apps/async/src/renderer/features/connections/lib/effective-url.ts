import {
    type Connection,
    type ConnectionDefaults,
    FACTORY_CONNECTION_DEFAULTS,
    isSentQueryRow,
    queryValueOf,
    resolvedHandshake,
} from '@mandor/schema';
import {
    computeDynamicValues,
    resolveTemplates,
    urlWithQuery,
    type QueryPairs,
    type VariableScope,
} from '@mandor/vars';

import { addressToKeep } from './address-to-keep.js';

/**
 * The url this connection dials, said in full: the template of the url with the enabled
 * params riding after whatever query the url already carries, every `{{var}}` resolved
 * against the scope of the window: the environment the connection owns and what stands under it.
 * This is a reading, never a field: the only owners of what goes out are the url and the table.
 */
export function effectiveUrlOf(
    connection: Connection,
    scope: VariableScope,
    defaults: ConnectionDefaults = FACTORY_CONNECTION_DEFAULTS,
): string {
    const templates: Record<string, string> = {
        url: addressToKeep(connection.url, connection.transport),
    };

    for (const [index, line] of (connection.params ?? []).entries()) {
        const at = String(index);

        templates[`param:${at}:key`] = line.key;
        templates[`param:${at}:value`] = line.value;
    }

    const resolved = resolveTemplates(templates, [
        ...scope,
        { name: 'dynamic', values: computeDynamicValues() },
    ]);

    return withParams(resolved.values['url'] ?? '', {
        written: queryOf(connection, resolved.values),
        encode: resolvedHandshake(connection, defaults).encodeUrl,
    });
}

/** The pairs the table says, resolved: on lines only, those with a name or a value. */
function queryOf(
    connection: Connection,
    values: Record<string, string>,
): [string, string | null][] {
    const pairs: [string, string | null][] = [];

    for (const [index, line] of (connection.params ?? []).entries()) {
        if (!isSentQueryRow(line)) {
            continue;
        }

        const at = String(index);

        pairs.push([
            values[`param:${at}:key`] ?? line.key,
            queryValueOf(line, values[`param:${at}:value`] ?? line.value),
        ]);
    }

    return pairs;
}

/** The query rides the way main appends it, so the bar never promises a different url. */
function withParams(base: string, query: QueryPairs): string {
    if (query.written.length === 0) {
        return base;
    }

    try {
        return urlWithQuery(base, query);
    } catch {
        return base;
    }
}
