import { useRef, type KeyboardEvent } from 'react';

import { useRemembered } from '../../hooks/useRemembered.js';
import { isComposing } from '../../lib/is-composing.js';

type TitleInputProps = {
    label: string;
    /** Asked to save what was written; the field shows `value` again once it has answered. */
    onCommit: (value: string) => Promise<void>;
    value: string;
};

/**
 * A title that is written where it is read. It wears the type of the heading around it and its
 * text stands where the heading's text stood: the box grows outwards. At rest it draws no line and
 * cuts a long name; the line comes with the pointer and takes the focus colour while it is
 * written. Enter and leaving save, Escape brings the name back, and a name left empty is not one.
 */
export function TitleInput({ label, onCommit, value }: TitleInputProps) {
    const [draft, setDraft] = useRemembered<string | null>(`title:${label}`, null);
    /** What is on its way, so that Enter and then leaving ask for it once. */
    const sent = useRef<string | null>(null);

    function commit(): void {
        const next = (draft ?? value).trim();

        if (next === '' || next === value) {
            setDraft(null);

            return;
        }

        if (sent.current === next) {
            return;
        }

        sent.current = next;
        void onCommit(next).finally(() => {
            // A later name may be on its way already, and what was written since is not saved.
            sent.current = sent.current === next ? null : sent.current;
            setDraft((now) => (now?.trim() === next ? null : now));
        });
    }

    function onKeyDown(event: KeyboardEvent<HTMLInputElement>): void {
        const action = new Map([
            ['Enter', commit],
            [
                'Escape',
                () => {
                    setDraft(null);
                },
            ],
        ]).get(event.key);

        if (action === undefined || isComposing(event)) {
            return;
        }

        event.preventDefault();
        event.stopPropagation();
        action();
    }

    return (
        <input
            aria-label={label}
            className="-mx-2.25 -my-px min-w-0 flex-1 truncate rounded-md border border-transparent bg-transparent px-2 outline-none hover:border-border-control"
            data-focus-frame=""
            data-part="title-input"
            onBlur={commit}
            onChange={(event) => {
                setDraft(event.currentTarget.value);
            }}
            onKeyDown={onKeyDown}
            spellCheck={false}
            type="text"
            value={draft ?? value}
        />
    );
}
