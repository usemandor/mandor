import { SearchIcon } from '@mandor/icons';
import { useLayoutEffect, useRef, type KeyboardEvent, type RefObject } from 'react';

import { EditableLine } from './EditableLine.js';
import { FieldBox } from './FieldBox.js';

type SearchInputProps = {
    /** The id of the result the line walks while the focus stays in it. */
    activeDescendant?: string | undefined;
    className?: string | undefined;
    /** The id of the list of results the line narrows and walks. */
    controls?: string | undefined;
    /** Receives the editable span, so the caller can put the caret in it from outside React. */
    editableRef?: RefObject<HTMLSpanElement | null> | undefined;
    label: string;
    onValueChange: (value: string) => void;
    /** The keys the line receives, after it has handled its own. */
    onKeyDown?: ((event: KeyboardEvent<HTMLSpanElement>) => void) | undefined;
    placeholder?: string | undefined;
    value: string;
};

/**
 * The field a list is narrowed with: one line of text behind the glyph that says so.
 *
 * The glyph is not a decoration the caller chose to hang on a plain field, it is what tells this
 * field apart from every other one-line field in the window. So it is drawn here and it is not
 * optional — a search field without it is a search field nobody recognises, and a field that took
 * it as a prop would be two components sharing a name. It draws its line like every field and
 * keeps the ground of whatever holds it.
 *
 * A line holds on to what is being typed until the focus leaves it. What narrows a list is no draft:
 * emptied by its owner, as the Escape of a dialog does, it shows empty with the focus still in it.
 */
export function SearchInput({
    activeDescendant,
    className,
    controls,
    editableRef,
    label,
    onValueChange,
    onKeyDown,
    placeholder,
    value,
}: SearchInputProps) {
    const own = useRef<HTMLSpanElement>(null);
    const line = editableRef ?? own;

    useLayoutEffect(() => {
        if (value === '') {
            line.current?.replaceChildren();
        }
    }, [line, value]);

    return (
        <FieldBox className={className} disabled={false} invalid={false} variant="search">
            <SearchIcon size="sm" />
            <EditableLine
                activeDescendant={activeDescendant}
                controls={controls}
                disabled={false}
                editableRef={line}
                invalid={false}
                label={label}
                onKeyDown={onKeyDown}
                onValueChange={onValueChange}
                placeholder={placeholder}
                role="searchbox"
                value={value}
            />
        </FieldBox>
    );
}
