import { useMessages } from '@mandor/i18n';
import type { Environment, Variable } from '@mandor/schema';
import {
    caretOffsetIn,
    type FieldVariant,
    Input,
    type PasteAround,
    placeCaretAt,
    type PopoverAnchor,
    rangeOfOffsets,
} from '@mandor/ui';
import { useRef, type KeyboardEvent, type ReactNode, type RefObject } from 'react';

import { useTokenReach } from '../../hooks/useTokenReach.js';
import { useVariableHover, type VariableHover } from '../../hooks/useVariableHover.js';
import { useVariableSuggestions } from '../../hooks/useVariableSuggestions.js';
import { useVariableScope } from '../../hooks/useVariableScope.js';
import { useWrittenCaret } from '../../hooks/useWrittenCaret.js';
import { caretAnchorOf } from '../../lib/caret-anchor.js';
import { completeVariable } from '../../lib/complete-variable.js';
import { fieldSegments } from '../../lib/field-segments.js';
import { opensToken, stepsOverClose } from '../../lib/opens-token.js';
import { pathValueOf, type PathField } from '../../lib/path-field.js';
import { HoveredParam } from './HoveredParam.js';
import { HoveredVariable } from './HoveredVariable.js';
import { SuggestionsPopover } from './SuggestionsPopover.js';

type VariableInputProps = {
    className?: string | undefined;
    /** The field is read and not written: it still paints its variables, and opens none of them. */
    disabled?: boolean | undefined;
    /** Why a disabled field cannot be written, said where the pointer rests on it. */
    disabledReason?: string | undefined;
    editableRef?: RefObject<HTMLSpanElement | null> | undefined;
    environment: Environment | undefined;
    invalid?: boolean | undefined;
    label: string;
    onChange: (value: string) => void;
    /**
     * The keys the field leaves alone, for an owner with a shortcut that has to work from here.
     * The field stops every key from reaching the panel around it, so a shortcut cannot wait up
     * there. While the suggestions are open they own the keys, and the owner hears none.
     */
    onKeyDown?: ((event: KeyboardEvent<HTMLSpanElement>) => void) | undefined;
    onVariablesChange: (variables: readonly Variable[]) => void;
    /** Sees a paste before it lands; `true` means it took the text and nothing is inserted. */
    onPasteText?: ((text: string, around: PasteAround) => boolean) | undefined;
    /** Sees a step back before the field takes it; `true` means the owner took it. */
    onUndo?: (() => boolean) | undefined;
    /** Whether its tokens open their popover: not inside one, where a second would close it. */
    openable?: boolean | undefined;
    /** The path of the request, when the field is its url: its names are painted and open. */
    path?: PathField | undefined;
    placeholder?: string | undefined;
    /** How much of a box the line draws: none when the owner already draws one around it. */
    variant?: FieldVariant | undefined;
    value: string;
};

/**
 * A field that speaks variables: it paints every `{{name}}` with the tone the environment
 * earns it, suggests the names that still fit while one is being written, and opens the
 * variable under the pointer to read it, edit it or declare it right there.
 *
 * Opening a variable with `{{` draws its close at once and leaves the caret inside it, the
 * way a code editor closes a bracket: the name is what the caret has written so far, and the
 * suggestions hang from that spot.
 *
 * Only writing asks for a name. A caret that a click, an arrow or leaving the field put inside
 * a token wrote nothing there, so no list comes up for it; and while a name is being written
 * the panel of a variable stays away, since two panels hanging from one token talk over each
 * other.
 *
 * Alt and the down arrow open the popover of the token the caret is on, with the focus in it.
 *
 * The environment in force and the write that changes it arrive from the owner — a
 * connection in Mandor Realtime, the workspace in Mandor Request. This component knows variables,
 * never who holds them.
 */
export function VariableInput({
    className,
    disabled = false,
    disabledReason,
    editableRef: editableRefOfCaller,
    environment,
    invalid = false,
    label,
    onChange,
    onKeyDown,
    onVariablesChange,
    onPasteText,
    onUndo,
    openable = true,
    path,
    placeholder,
    variant = 'text',
    value,
}: VariableInputProps): ReactNode {
    const ownEditable = useRef<HTMLSpanElement | null>(null);
    // The caller's ref, when given, IS the line: the same node, heard once.
    const editableRef = editableRefOfCaller ?? ownEditable;
    const caret = useWrittenCaret();
    const caretAnchor = useRef<PopoverAnchor>({
        getBoundingClientRect: () => caretAnchorOf(editableRef.current, caret.atRef.current),
    });
    const hover = useVariableHover();
    const reach = useTokenReach(hover, editableRef, openable);
    const scope = useVariableScope(environment);

    const suggestions = useVariableSuggestions({
        caret: caret.at,
        complete: (name) => {
            const node = editableRef.current;

            if (node === null) {
                return;
            }

            if (!completeVariable(node, name, caret.atRef.current ?? undefined)) {
                onChange(node.textContent);
            }

            caret.forget();
        },
        scope,
        value,
    });

    /** `{{` just typed opens a token: its close is drawn at once, the caret stays inside. */
    function onValueChangeIn(next: string): void {
        const node = editableRef.current;

        // Leaving the field reports its text once more: nothing was written, nothing is asked.
        if (next === value) {
            return;
        }

        hover.close();

        if (node === null) {
            onChange(next);

            return;
        }

        const at = caretOffsetIn(node);

        if (!opensToken(next, at)) {
            caret.write(at);
            onChange(next);

            return;
        }

        // Written by hand and not by the browser: a close in the history of the field would be
        // stepped back and drawn again, and Ctrl+Z would never get past it.
        rangeOfOffsets(node, at, at).insertNode(document.createTextNode('}}'));
        placeCaretAt(node, at);
        caret.write(at);
        onChange(node.textContent);
    }

    /** A `}` typed over the close drawn in advance steps over it, so `{{name}}` typed whole stays whole. */
    function onKeyDownIn(event: KeyboardEvent<HTMLSpanElement>): void {
        const node = editableRef.current;
        const at = node === null ? null : caretOffsetIn(node);

        if (node !== null && event.key === '}' && stepsOverClose(node.textContent, at)) {
            event.preventDefault();
            placeCaretAt(node, at + 1);
            caret.write(at + 1);

            return;
        }

        if (!suggestions.open && reach.openFromKeyboard(event)) {
            return;
        }

        caret.onKeyDown(event);
        suggestions.onKeyDown(event);

        if (!suggestions.open) {
            onKeyDown?.(event);
        }
    }

    /** The list of suggestions and a popover never hang from the field at once. */
    const quiet = suggestions.open || disabled || !openable;

    return (
        <div
            className="contents"
            data-part="variable-input"
            onBlur={caret.forget}
            onPointerDown={caret.onPointerDown}
            onPointerOut={reach.onPointerOut}
            onPointerOver={reach.onPointerOver}
        >
            <Input
                className={className}
                disabled={disabled}
                disabledReason={disabledReason}
                editableRef={editableRef}
                invalid={invalid}
                label={label}
                onValueChange={onValueChangeIn}
                onKeyDown={onKeyDownIn}
                onPasteText={onPasteText}
                onUndo={onUndo}
                placeholder={placeholder}
                segments={fieldSegments(value, scope, path?.rows)}
                variant={variant}
                value={value}
            />
            <SuggestionsPopover anchor={caretAnchor} suggestions={suggestions} />
            <HoveredParam hover={hover} onLeave={reach.takeBack} path={path} quiet={quiet}>
                <PathValueField
                    environment={environment}
                    hover={hover}
                    onVariablesChange={onVariablesChange}
                    path={path}
                />
            </HoveredParam>
            <HoveredVariable
                environment={environment}
                hover={hover}
                onLeave={reach.takeBack}
                onVariablesChange={onVariablesChange}
                quiet={quiet}
                scope={scope}
            />
        </div>
    );
}

/** The value of one path param, written from inside its popover. */
function PathValueField({
    environment,
    hover,
    onVariablesChange,
    path,
}: Pick<VariableInputProps, 'environment' | 'onVariablesChange' | 'path'> & {
    hover: VariableHover;
}) {
    const messages = useMessages('environment');
    const name = hover.token?.name;

    if (path === undefined || name === undefined) {
        return null;
    }

    return (
        <VariableInput
            environment={environment}
            label={messages('pathValue')}
            onChange={(value) => {
                path.onValueChange(name, value);
            }}
            onVariablesChange={onVariablesChange}
            openable={false}
            value={pathValueOf(path.rows, name)}
        />
    );
}
