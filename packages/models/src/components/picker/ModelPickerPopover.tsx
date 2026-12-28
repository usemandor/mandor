import { useMessages } from '@mandor/i18n';
import { fireAndForget, useShellStore } from '@mandor/shell';
import { Popover, PopoverPanel, PopoverTrigger, type CodeEditorHandle } from '@mandor/ui';
import { withReferenceAt, type WrittenReference } from '@mandor/validate';
import { useRef, useState, type ReactElement } from 'react';

import { moveSchemaToModel } from '../../lib/move-schema-to-model.js';
import { ModelNameField } from './ModelNameField.js';
import { ModelPicker } from './ModelPicker.js';

export type ModelPickerPopoverProps = {
    /** The one control that opens the list. */
    children: ReactElement;
    /** The schema of the editor beside, which the choice is written into. */
    text: string;
    /** That editor, asked where its caret stands and given the focus back. */
    editorOf: () => Pick<CodeEditorHandle, 'caret' | 'placeCaret'> | null;
    onChange: (schema: string) => void;
    /** The side of the control the panel opens on; under it when not said. */
    side?: 'left' | 'right' | undefined;
};

/**
 * The list of models under a control: choosing one writes its `$ref` into the schema, and a
 * schema with something written can be saved as a new model, which leaves its `$ref`. The focus
 * then goes to the editor, after the `$ref`; dismissed, it goes back to the control.
 */
export function ModelPickerPopover({
    children,
    editorOf,
    onChange,
    side,
    text,
}: ModelPickerPopoverProps) {
    const messages = useMessages('models');
    const workspaceId = useShellStore((state) => state.activeWorkspaceId);
    const [open, setOpen] = useState(false);
    const [naming, setNaming] = useState(false);
    /** Where the editor takes the caret once the panel closes; nowhere when it was dismissed. */
    const landing = useRef<number | null>(null);

    function show(next: boolean): void {
        setOpen(next);
        setNaming(false);
    }

    function land({ caret }: WrittenReference): void {
        landing.current = caret;
        show(false);
    }

    function closed(): boolean {
        const caret = landing.current;

        if (caret === null) {
            return false;
        }

        landing.current = null;
        editorOf()?.placeCaret(caret);

        return true;
    }

    return (
        <Popover onOpenChange={show} open={open}>
            <PopoverTrigger>{children}</PopoverTrigger>
            <PopoverPanel
                label={messages('useModel')}
                onCloseFocus={closed}
                onEscape={() => {
                    setNaming(false);

                    return naming;
                }}
                shape="list"
                side={side}
            >
                <Choice
                    naming={naming}
                    onCancel={() => {
                        setNaming(false);
                    }}
                    onName={(name) => {
                        land(withReferenceAt('', 0, name));

                        if (workspaceId !== null) {
                            fireAndForget(moveSchemaToModel(workspaceId, name, text, onChange));
                        }
                    }}
                    onPick={(name) => {
                        const written = withReferenceAt(text, editorOf()?.caret() ?? 0, name);

                        land(written);
                        onChange(written.text);
                    }}
                    onSave={() => {
                        setNaming(true);
                    }}
                    saveable={text.trim() !== ''}
                />
            </PopoverPanel>
        </Popover>
    );
}

type ChoiceProps = {
    naming: boolean;
    saveable: boolean;
    onCancel: () => void;
    onName: (name: string) => void;
    onPick: (name: string) => void;
    onSave: () => void;
};

/** What the panel holds: the list, or the name of the model being made. */
function Choice({ naming, onCancel, onName, onPick, onSave, saveable }: ChoiceProps) {
    if (naming) {
        return <ModelNameField onCancel={onCancel} onName={onName} />;
    }

    return <ModelPicker onPick={onPick} onSave={onSave} saveable={saveable} />;
}
