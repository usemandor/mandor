import { PREFERENCE_DEFINITIONS } from '@mandor/schema';

import { usePreferences } from '../../preferences-context.js';
import { PreferenceRow } from './PreferenceRow.js';

type SectionPreferenceRowsProps = {
    section: string;
};

/** The rows of the preferences of one section, in the order the definitions give them. */
export function SectionPreferenceRows({ section }: SectionPreferenceRowsProps) {
    const preferences = usePreferences();

    return PREFERENCE_DEFINITIONS.filter((definition) => definition.section === section).map(
        (definition) => (
            <PreferenceRow
                definition={definition}
                key={definition.key}
                onValueChange={preferences.writePreference}
                value={preferences.values[definition.key]}
            />
        ),
    );
}
