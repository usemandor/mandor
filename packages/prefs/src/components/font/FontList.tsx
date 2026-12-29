import { useTranslator } from '@mandor/i18n';
import { CheckIcon } from '@mandor/icons';
import { faceRef, ListRow, RowLabel, SearchInput, useListWalk, useRowWindow } from '@mandor/ui';
import { useEffect, useEffectEvent, useId, useRef, useState } from 'react';

import type { SystemFonts } from '../../hooks/useSystemFonts.js';
import { fontRows, isFontOption, type FontOption, type FontRow } from '../../lib/font-rows.js';
import { isSymbolFamily } from '../../lib/symbol-family.js';

type FontListProps = {
    chosen: string;
    fonts: SystemFonts;
    label: string;
    onPick: (family: string) => void;
};

/**
 * The installed fonts, narrowed by what is written, each named in its own letters. The field
 * takes the focus when the names arrive and keeps it while the arrows walk the lines, and only the lines in view are drawn, so only
 * their fonts are loaded.
 */
export function FontList({ chosen, fonts, label, onPick }: FontListProps) {
    const translate = useTranslator();
    const listId = useId();
    const scroller = useRef<HTMLDivElement>(null);
    const search = useRef<HTMLSpanElement>(null);
    const [query, setQuery] = useState('');
    const rows = fontRows({
        chosen,
        families: fonts.families,
        fixed: fonts.fixed,
        labels: {
            own: translate('preferences:fontOwn'),
            fixed: translate('preferences:fontFixedWidth'),
            others: translate('preferences:fontOthers'),
        },
        measuring: fonts.measuring,
        query,
        symbol: isSymbolFamily,
    });
    const options = rows.filter(isFontOption);
    const held = Math.max(
        0,
        options.findIndex((option) => option.value === chosen),
    );
    const walk = useListWalk(
        listId,
        options.length,
        (index) => {
            const option = options[index];

            if (option !== undefined) {
                onPick(option.value);
            }
        },
        { from: held },
    );
    const walkedRow = rows.findIndex((row) => row === options[walk.active]);
    const view = useRowWindow({
        count: rows.length,
        kept: [walkedRow],
        keyOf: (index) => index,
        scroller: () => scroller.current,
    });
    // The line walked to may not be drawn yet: the window brings it, and the walk shows it.
    const reveal = useEffectEvent((row: number) => {
        view.scrollTo(Math.max(0, row));
    });

    useEffect(() => {
        reveal(walkedRow);
    }, [walkedRow]);

    // The font held may be among the last to be told apart: the walk goes to it then, unless
    // the reader has already moved or written.
    const settle = useEffectEvent(() => {
        if (walk.active === 0 && query === '') {
            walk.walkTo(held);
        }
    });

    useEffect(() => {
        if (!fonts.measuring) {
            settle();
        }
    }, [fonts.measuring]);

    // The panel opened before there was anything in it to take the focus.
    useEffect(() => {
        search.current?.focus();
    }, []);

    return (
        <div className="flex min-h-0 flex-col gap-gap-tight" data-part="font-list">
            <SearchInput
                activeDescendant={walk.active < 0 ? undefined : walk.rowId(walk.active)}
                className="shrink-0"
                controls={listId}
                editableRef={search}
                label={translate('preferences:fontSearch')}
                onKeyDown={walk.onKeyDown}
                onValueChange={(next) => {
                    setQuery(next);
                    walk.restart();
                }}
                placeholder={translate('preferences:fontSearch')}
                value={query}
            />
            <div
                aria-label={label}
                className="min-h-0 overflow-y-auto"
                data-part="font-list-scroller"
                id={listId}
                ref={scroller}
                role="listbox"
            >
                <div data-part="font-list-viewport" data-total-size={`${String(view.total)}px`}>
                    <div
                        data-offset={`${String(view.drawn[0]?.start ?? 0)}px`}
                        data-part="font-list-window"
                    >
                        {view.drawn.map(({ index, key }) => (
                            <FontLine
                                chosen={chosen}
                                key={key}
                                onPick={onPick}
                                options={options}
                                row={rows[index]}
                                walk={walk}
                            />
                        ))}
                    </div>
                </div>
            </div>
            <NoFont shown={rows.length === 0 && !fonts.measuring} />
        </div>
    );
}

type FontLineProps = {
    chosen: string;
    options: readonly FontOption[];
    row: FontRow | undefined;
    walk: ReturnType<typeof useListWalk>;
    onPick: (family: string) => void;
};

/** A line of the list: the title of a group, or a font written in its own letters. */
function FontLine({ chosen, onPick, options, row, walk }: FontLineProps) {
    if (row === undefined) {
        return null;
    }

    if (row.kind === 'heading') {
        return <FontHeading label={row.label} />;
    }

    const at = options.indexOf(row);

    return (
        <ListRow
            className="rounded-md pe-pad-control"
            id={walk.rowId(at)}
            onPointed={() => {
                walk.walkTo(at);
            }}
            onSelect={() => {
                onPick(row.value);
            }}
            selected={at === walk.active}
            tabIndex={-1}
        >
            <FontName face={row.face} label={row.label} />
            <ChosenMark shown={row.value === chosen} />
        </ListRow>
    );
}

/** The name of a font, in its own letters when those can be read. */
function FontName({ face, label }: { face: string | undefined; label: string }) {
    if (face === undefined) {
        return <RowLabel>{label}</RowLabel>;
    }

    return (
        <span className="flex min-w-0 items-center" data-face="" ref={faceRef(face)}>
            <RowLabel>{label}</RowLabel>
        </span>
    );
}

/** The title of a group of fonts, as tall as a line so the list counts it as one. */
function FontHeading({ label }: { label: string }) {
    return (
        <div
            className="flex h-row items-end px-pad-control pb-1 text-xs text-text-secondary"
            data-part="font-heading"
            role="presentation"
        >
            {label}
        </div>
    );
}

/** The mark of the font held, at the end of its line. */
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
function NoFont({ shown }: { shown: boolean }) {
    const translate = useTranslator();

    if (!shown) {
        return null;
    }

    return (
        <p className="px-pad-control py-1 text-text-secondary">
            {translate('preferences:fontNone')}
        </p>
    );
}
