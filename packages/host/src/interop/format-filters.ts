import type { InteropFormat } from '@mandor/interop-core';
import type { FileFilter } from 'electron';
import { extname } from 'node:path';

/** What the open dialog offers: every file a listed format reads, under the name of its format. */
export function openFiltersOf(formats: readonly InteropFormat[]): FileFilter[] {
    return formats.map((format) => ({ name: format.label, extensions: [...format.reads] }));
}

/**
 * What the save dialog offers for the name of an export: the format that writes its extension, or
 * every format handed in when the name carries none of theirs. A format that can also be JSON is
 * offered as JSON too, under a filter of its own, so choosing it changes the extension.
 */
export function saveFiltersOf(
    formats: readonly InteropFormat[],
    suggestedName: string,
): FileFilter[] {
    const extension = extname(suggestedName).slice(1);
    const named = formats.filter((format) => format.writes.includes(extension));

    return (named.length > 0 ? named : formats).flatMap(filtersOfOne);
}

function filtersOfOne({ label, writes, json }: InteropFormat): FileFilter[] {
    const own = { name: label, extensions: [...writes] };

    return json === true ? [own, { name: `${label} JSON`, extensions: ['json'] }] : [own];
}
