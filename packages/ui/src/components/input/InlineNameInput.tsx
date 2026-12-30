import {
    useEffect,
    useRef,
    useState,
    type KeyboardEvent,
    type ReactElement,
    type SyntheticEvent,
} from 'react';

import { useRowFocusReturn } from '../../hooks/useRowFocusReturn.js';
import { cn } from '../../lib/cn.js';
import { isComposing } from '../../lib/is-composing.js';
import { Tooltip } from '../tooltip/Tooltip.js';

type InlineNameInputProps = {
    autoFocus?: boolean;
    label: string;
    onCancel: () => void;
    onCommit: (value: string) => boolean;
    /** What Escape means to the row, when it means more than letting the field go. */
    onEscape?: (() => void) | undefined;
    /** What leaving the field means, when the name is only taken by saying so with Enter. */
    onLeave?: (() => void) | undefined;
    /** Why a draft cannot be taken: the field says so on Enter and stays open. */
    refusal?: ((draft: string) => string | undefined) | undefined;
    value: string;
};

/**
 * Edits a row name in place. It stands where the name stood, and the row keeps everything else:
 * the glyph before it and the actions after it. Enter on a name the row refuses keeps the field
 * open and marked; leaving the field with one, or with nothing typed, lets it go, the way a file
 * manager drops a rename nobody finished. Escape lets it go too, unless the row reads it as more:
 * the field of a row made a moment ago takes the making back with it. After either key the focus
 * goes back to the row.
 *
 * What happens inside the field stays in the field. A click that places the caret is not a
 * click on the row, and a double click that takes a word does not start another rename.
 */
export function InlineNameInput({
    autoFocus = true,
    label,
    onCancel,
    onCommit,
    onEscape,
    onLeave,
    refusal,
    value,
}: InlineNameInputProps) {
    const editableRef = useRef<HTMLSpanElement>(null);
    const rowFocus = useRowFocusReturn();
    const [draft, setDraft] = useState(value);
    const [invalid, setInvalid] = useState(false);
    const [reason, setReason] = useState<string | undefined>(undefined);
    const leave = onLeave ?? commitOrLetGo;

    function commit(): void {
        const why = refusal?.(draft);

        setReason(why);
        setInvalid(why !== undefined || !onCommit(draft));
    }

    function commitOrLetGo(): void {
        if (draft.trim() === '' || refusal?.(draft) !== undefined || !onCommit(draft)) {
            onCancel();
        }
    }

    function onKeyDown(event: KeyboardEvent<HTMLSpanElement>): void {
        const action = new Map([
            ['Escape', onEscape ?? onCancel],
            ['Enter', commit],
        ]).get(event.key);

        event.stopPropagation();

        if (action === undefined || isComposing(event)) {
            return;
        }

        event.preventDefault();
        rowFocus.keep(event.currentTarget);
        action();
    }

    useEffect(() => {
        if (!autoFocus) {
            return;
        }

        const editable = editableRef.current;

        if (editable === null) {
            return;
        }

        const selection = window.getSelection();
        const range = document.createRange();

        editable.focus();
        range.selectNodeContents(editable);
        selection?.removeAllRanges();
        selection?.addRange(range);
    }, [autoFocus]);

    return (
        <RefusalTip asked={refusal !== undefined} reason={reason}>
            <span
                aria-invalid={invalid}
                aria-label={label}
                className={cn(
                    // It stands where the name stood, with no height of its own: the type and the line
                    // are the row's. Unlike the other fields it is white on any ground — the name being
                    // written stands out of the row it renames — and its grey line stays put with the
                    // focus: the caret already says where the typing goes. A draft the row rejects
                    // wears the wavy underline of a word the spellchecker doubts. One line, like the
                    // name it replaces: a long draft scrolls under the caret instead of wrapping.
                    'min-w-0 flex-1 overflow-hidden border border-border-strong bg-surface-card px-1 whitespace-nowrap outline-none',
                    invalid &&
                        'underline decoration-border-error decoration-wavy underline-offset-2',
                )}
                contentEditable="plaintext-only"
                data-part="inline-name-input"
                onBlur={() => {
                    rowFocus.forget();
                    leave();
                }}
                onClick={(event) => {
                    event.stopPropagation();
                }}
                onDoubleClick={(event) => {
                    event.stopPropagation();
                }}
                onInput={(event: SyntheticEvent<HTMLSpanElement>) => {
                    setDraft(event.currentTarget.textContent);
                    setInvalid(false);
                    setReason(undefined);
                }}
                onKeyDown={onKeyDown}
                ref={editableRef}
                role="textbox"
                suppressContentEditableWarning
            >
                {value}
            </span>
        </RefusalTip>
    );
}

type RefusalTipProps = { asked: boolean; children: ReactElement; reason: string | undefined };

/** Why the draft was refused, under the field; a field nobody asks for reasons wears nothing. */
function RefusalTip({ asked, children, reason }: RefusalTipProps) {
    if (!asked) {
        return children;
    }

    return (
        <Tooltip content={reason ?? ''} open={reason !== undefined}>
            {children}
        </Tooltip>
    );
}
