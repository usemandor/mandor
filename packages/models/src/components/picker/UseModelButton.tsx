import { useMessages } from '@mandor/i18n';
import { fireAndForget, useShellStore } from '@mandor/shell';
import {
    EditorRailButton,
    Popover,
    PopoverPanel,
    PopoverTrigger,
    useEditorRailSide,
} from '@mandor/ui';
import { withReferenceAt } from '@mandor/validate';
import { useState } from 'react';

import { moveSchemaToModel } from '../../lib/move-schema-to-model.js';
import { ModelNameField } from './ModelNameField.js';
import { ModelPicker } from './ModelPicker.js';

type UseModelButtonProps = {
    /** The schema of the editor beside, which the choice is written into. */
    text: string;
    /** Where its caret stands, asked when a model is chosen. */
    caretOf: () => number;
    onChange: (schema: string) => void;
};

/**
 * The button of a schema editor that uses a model: it opens the list, writes the `$ref` of the
 * one chosen, or saves the schema on screen as a new model and leaves its `$ref`.
 */
export function UseModelButton({ caretOf, onChange, text }: UseModelButtonProps) {
    const messages = useMessages('models');
    const workspaceId = useShellStore((state) => state.activeWorkspaceId);
    const { towardEditor } = useEditorRailSide();
    const [open, setOpen] = useState(false);
    const [naming, setNaming] = useState(false);

    function show(next: boolean): void {
        setOpen(next);
        setNaming(false);
    }

    return (
        <Popover onOpenChange={show} open={open}>
            <PopoverTrigger>
                <EditorRailButton icon="model" label={messages('useModel')} />
            </PopoverTrigger>
            <PopoverPanel
                label={messages('useModel')}
                onEscape={() => {
                    setNaming(false);

                    return naming;
                }}
                shape="list"
                side={towardEditor}
            >
                <Choice
                    naming={naming}
                    onCancel={() => {
                        setNaming(false);
                    }}
                    onName={(name) => {
                        show(false);

                        if (workspaceId !== null) {
                            fireAndForget(moveSchemaToModel(workspaceId, name, text, onChange));
                        }
                    }}
                    onPick={(name) => {
                        show(false);
                        onChange(withReferenceAt(text, caretOf(), name));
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
