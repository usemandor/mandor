import { useTranslator } from '@mandor/i18n';
import { CheckIcon } from '@mandor/icons';
import type { EDITOR_THEME_PREFERENCES } from '@mandor/schema';
import {
    ColorDots,
    EDITOR_THEMES,
    ListRow,
    RowLabel,
    SearchInput,
    useListWalk,
    type EditorThemeTone,
} from '@mandor/ui';
import { useId, useState } from 'react';

import { themeDots } from '../../lib/editor-theme-look.js';
import { preferenceOptionLabel } from '../../lib/preference-option-key.js';

type EditorThemeListProps = {
    chosen: string;
    definition: (typeof EDITOR_THEME_PREFERENCES)[number];
    tone: EditorThemeTone;
    onPick: (id: string) => void;
    onPreview: (id: string | null) => void;
};

/**
 * The editor themes of one tone, narrowed by what is written. The field keeps the focus, and the
 * arrows and the pointer walk the lines, each tried as it is stood on.
 */
export function EditorThemeList({
    chosen,
    definition,
    onPick,
    onPreview,
    tone,
}: EditorThemeListProps) {
    const translate = useTranslator();
    const listId = useId();
    const [query, setQuery] = useState('');

    function matching(written: string) {
        const wanted = written.trim().toLocaleLowerCase();

        return EDITOR_THEMES[tone]
            .map((theme) => ({
                name: preferenceOptionLabel(definition, theme.id, translate),
                theme,
            }))
            .filter((match) => match.name.toLocaleLowerCase().includes(wanted));
    }

    const matches = matching(query);
    const walk = useListWalk(
        listId,
        matches.length,
        (index) => {
            const match = matches[index];

            if (match !== undefined) {
                onPick(match.theme.id);
            }
        },
        {
            from: EDITOR_THEMES[tone].findIndex((theme) => theme.id === chosen),
            onWalk: (index) => {
                onPreview(matches[index]?.theme.id ?? null);
            },
        },
    );

    return (
        <div className="flex min-h-0 flex-col gap-gap-tight" data-part="editor-theme-list">
            <SearchInput
                activeDescendant={walk.active < 0 ? undefined : walk.rowId(walk.active)}
                className="shrink-0"
                controls={listId}
                label={translate('preferences:editorThemeSearch')}
                onKeyDown={walk.onKeyDown}
                onValueChange={(next) => {
                    setQuery(next);
                    walk.restart();
                    onPreview(matching(next)[0]?.theme.id ?? null);
                }}
                placeholder={translate('preferences:editorThemeSearch')}
                value={query}
            />
            <div
                aria-label={translate(definition.labelKey)}
                className="min-h-0 overflow-y-auto"
                id={listId}
                role="listbox"
            >
                {matches.map(({ name, theme }, index) => (
                    <ListRow
                        className="rounded-md pe-pad-control"
                        id={walk.rowId(index)}
                        key={theme.id}
                        onPointed={() => {
                            walk.walkTo(index);
                        }}
                        onSelect={() => {
                            onPick(theme.id);
                        }}
                        selected={index === walk.active}
                        tabIndex={-1}
                    >
                        <ColorDots colors={themeDots(theme)} />
                        <RowLabel>{name}</RowLabel>
                        <ChosenMark shown={theme.id === chosen} />
                    </ListRow>
                ))}
            </div>
            <NoTheme shown={matches.length === 0} />
        </div>
    );
}

/** The mark of the theme held today, at the end of its line. */
function ChosenMark({ shown }: { shown: boolean }) {
    if (!shown) {
        return null;
    }

    return (
        <span className="ms-auto flex shrink-0 items-center" data-part="chosen-mark">
            <CheckIcon size="sm" />
        </span>
    );
}

/** Says that nothing is called as written. */
function NoTheme({ shown }: { shown: boolean }) {
    const translate = useTranslator();

    if (!shown) {
        return null;
    }

    return (
        <p className="px-pad-control py-1 text-text-secondary">
            {translate('preferences:editorThemeNone')}
        </p>
    );
}
