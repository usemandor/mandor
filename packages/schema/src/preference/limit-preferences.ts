import type { PreferenceDefinition } from './preference-definition.js';
import { KIB_BYTES, MIB_BYTES, sizeNameOf } from './size-name.js';

/** A list of sizes, each kept as a number of `unit` and read by the name of the size. */
function sizes(unit: number, ...values: string[]) {
    const optionNames = Object.fromEntries(
        values.map((value) => [value, sizeNameOf(Number(value) * unit)]),
    );

    return { optionNames, values };
}

/**
 * What can stop somebody's work, each with the value Mandor ships it at: the person raises or
 * lowers it, and nothing warns them for doing so. The sizes are numbers of mebibytes, of
 * kibibytes for Markdown, and the last two stand in the sections of the history and the activity.
 */
export const LIMIT_PREFERENCES = [
    {
        defaultValue: '256',
        helpKey: 'preferences:limitImportFileHelp',
        key: 'limits.importFileMb',
        labelKey: 'preferences:limitImportFile',
        scope: 'app',
        section: 'limits-import',
        type: 'select',
        ...sizes(MIB_BYTES, '64', '128', '256', '500'),
    },
    {
        defaultValue: '1024',
        helpKey: 'preferences:limitImportBatchHelp',
        key: 'limits.importBatchMb',
        labelKey: 'preferences:limitImportBatch',
        scope: 'app',
        section: 'limits-import',
        type: 'select',
        ...sizes(MIB_BYTES, '512', '1024', '2048', '4096'),
    },
    {
        defaultValue: '60',
        helpKey: 'preferences:limitImportReadHelp',
        key: 'limits.importReadSeconds',
        labelKey: 'preferences:limitImportRead',
        optionAmounts: {
            '30': { count: 30, unitKey: 'preferences:unitSeconds' },
            '60': { count: 1, unitKey: 'preferences:unitMinutes' },
            '180': { count: 3, unitKey: 'preferences:unitMinutes' },
            '600': { count: 10, unitKey: 'preferences:unitMinutes' },
        },
        scope: 'app',
        section: 'limits-import',
        type: 'select',
        values: ['30', '60', '180', '600'],
    },
    {
        defaultValue: '5',
        helpKey: 'preferences:limitFormatHelp',
        key: 'limits.formatMb',
        labelKey: 'preferences:limitFormat',
        scope: 'app',
        section: 'limits-payloads',
        type: 'select',
        ...sizes(MIB_BYTES, '1', '5', '10', '25', '50'),
    },
    {
        defaultValue: '1',
        helpKey: 'preferences:limitHexHelp',
        key: 'limits.hexMb',
        labelKey: 'preferences:limitHex',
        scope: 'app',
        section: 'limits-payloads',
        type: 'select',
        ...sizes(MIB_BYTES, '1', '2', '5', '10'),
    },
    {
        defaultValue: '256',
        helpKey: 'preferences:limitMarkdownHelp',
        key: 'limits.markdownKb',
        labelKey: 'preferences:limitMarkdown',
        scope: 'app',
        section: 'limits-payloads',
        type: 'select',
        ...sizes(KIB_BYTES, '256', '512', '1024', '2048'),
    },
    {
        defaultValue: '2',
        helpKey: 'preferences:limitCompareHelp',
        key: 'limits.compareMb',
        labelKey: 'preferences:limitCompare',
        scope: 'app',
        section: 'limits-payloads',
        type: 'select',
        ...sizes(MIB_BYTES, '1', '2', '5', '10'),
    },
    {
        defaultValue: '16',
        helpKey: 'preferences:limitSchemaHelp',
        key: 'limits.schemaMb',
        labelKey: 'preferences:limitSchema',
        scope: 'app',
        section: 'limits-search',
        type: 'select',
        ...sizes(MIB_BYTES, '16', '32', '64', '128'),
    },
    {
        defaultValue: '1',
        helpKey: 'preferences:limitSearchFileHelp',
        key: 'limits.searchFileMb',
        labelKey: 'preferences:limitSearchFile',
        scope: 'app',
        section: 'limits-search',
        type: 'select',
        ...sizes(MIB_BYTES, '1', '5', '10', '25'),
    },
    {
        defaultValue: '500',
        helpKey: 'preferences:limitSearchResultsHelp',
        key: 'limits.searchResults',
        labelKey: 'preferences:limitSearchResults',
        scope: 'app',
        section: 'limits-search',
        type: 'select',
        unitKey: 'preferences:unitResults',
        values: ['500', '1000', '2500', '5000'],
    },
    {
        defaultValue: '1024',
        helpKey: 'preferences:historyBodySpaceHelp',
        key: 'history.maxBodyMb',
        labelKey: 'preferences:historyBodySpace',
        scope: 'app',
        section: 'history',
        type: 'select',
        ...sizes(MIB_BYTES, '256', '1024', '2048', '5120'),
    },
    {
        defaultValue: '2',
        helpKey: 'preferences:activityMemoryHelp',
        key: 'activity.maxMb',
        labelKey: 'preferences:activityMemory',
        scope: 'app',
        section: 'activity',
        type: 'select',
        ...sizes(MIB_BYTES, '2', '5', '10', '25', '50'),
    },
] as const satisfies readonly PreferenceDefinition[];
