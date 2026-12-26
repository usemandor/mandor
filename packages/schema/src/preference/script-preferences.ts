import type { PreferenceDefinition } from './preference-definition.js';

/**
 * How much a script may take before it is stopped or runs without the body. They start at the
 * values of the factory; raising them is the person's call.
 */
export const SCRIPT_PREFERENCES = [
    {
        defaultValue: '5',
        helpKey: 'preferences:scriptTimeHelp',
        key: 'scripts.maxSeconds',
        labelKey: 'preferences:scriptTime',
        scope: 'app',
        section: 'scripts',
        type: 'select',
        values: ['5', '10', '30', '60'],
    },
    {
        defaultValue: '2',
        helpKey: 'preferences:scriptBodyHelp',
        key: 'scripts.maxBodyMb',
        labelKey: 'preferences:scriptBody',
        optionNames: { '2': '2 MB', '5': '5 MB', '10': '10 MB', '25': '25 MB' },
        scope: 'app',
        section: 'scripts',
        type: 'select',
        values: ['2', '5', '10', '25'],
    },
] as const satisfies readonly PreferenceDefinition[];
