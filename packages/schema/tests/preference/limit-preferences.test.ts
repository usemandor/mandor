import { describe, expect, it } from 'vitest';

import { LIMIT_PREFERENCES } from '../../src/preference/limit-preferences.js';
import { PREFERENCE_DEFINITIONS } from '../../src/preference/preference-definitions.js';
import { resolvePreferenceValues } from '../../src/preference/preference-values.js';

describe('the limits that can stop somebody', () => {
    it('are all preferences of the app', () => {
        expect(PREFERENCE_DEFINITIONS).toEqual(expect.arrayContaining([...LIMIT_PREFERENCES]));
    });

    /** What Mandor did before the settings existed is what it keeps doing until changed. */
    it('start where Mandor already stood', () => {
        const values: Record<string, string> = resolvePreferenceValues({});

        expect(Object.fromEntries(LIMIT_PREFERENCES.map(({ key }) => [key, values[key]]))).toEqual({
            'activity.maxMb': '2',
            'history.maxBodyMb': '1024',
            'limits.compareMb': '2',
            'limits.formatMb': '5',
            'limits.hexMb': '1',
            'limits.importBatchMb': '1024',
            'limits.importFileMb': '256',
            'limits.importReadSeconds': '60',
            'limits.markdownKb': '256',
            'limits.schemaMb': '16',
            'limits.searchFileMb': '1',
            'limits.searchResults': '500',
        });
    });

    it.each(LIMIT_PREFERENCES.map((definition) => [definition.key, definition] as const))(
        '%s offers its default among its options and only whole numbers',
        (_key, definition) => {
            expect(definition.values).toContain(definition.defaultValue);
            expect(definition.values.every((value) => /^[1-9]\d*$/.test(value))).toBe(true);
        },
    );

    it.each(
        LIMIT_PREFERENCES.filter((definition) => 'optionNames' in definition).map(
            (definition) => [definition.key, definition] as const,
        ),
    )('%s names each of its sizes', (_key, definition) => {
        expect(Object.keys(definition.optionNames)).toEqual([...definition.values]);
    });

    it('names the sizes of each option in the unit its value is kept in', () => {
        const named = (key: string) => {
            const definition = LIMIT_PREFERENCES.find((each) => each.key === key);

            return definition !== undefined && 'optionNames' in definition
                ? Object.values(definition.optionNames)
                : [];
        };

        expect(named('limits.importBatchMb')).toEqual(['512 MB', '1 GB', '2 GB', '4 GB']);
        expect(named('limits.markdownKb')).toEqual(['256 kB', '512 kB', '1 MB', '2 MB']);
    });

    it('reads each wait as seconds or minutes', () => {
        const wait = LIMIT_PREFERENCES.find(
            (definition) => definition.key === 'limits.importReadSeconds',
        );

        expect(Object.keys(wait?.optionAmounts ?? {}).sort()).toEqual(
            [...(wait?.values ?? [])].sort(),
        );
    });
});
