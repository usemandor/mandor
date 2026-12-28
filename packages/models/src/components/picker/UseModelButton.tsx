import { useMessages } from '@mandor/i18n';
import { fireAndForget, useShellStore } from '@mandor/shell';
import {
    EditorRailButton,
    Popover,
    PopoverPanel,
    PopoverTrigger,
    useEditorRailSide,
    type CodeEditorHandle,
} from '@mandor/ui';
import { withReferenceAt, type WrittenReference } from '@mandor/validate';
import { useRef, useState } from 'react';

import { moveSchemaToModel } from '../../lib/move-schema-to-model.js';
import { ModelNameField } from './ModelNameField.js';
import { ModelPicker } from './ModelPicker.js';

type UseModelButtonProps = {
    /** The schema of the editor beside, which the choice is written into. */
    text: string;
    /** That editor, asked where its caret stands and given the focus back. */
    editorOf: () => Pick<CodeEditorHandle, 'caret' | 'placeCaret'> | null;
    onChange: (schema: string) => void;
};

/**
 * The button of a schema editor that uses a model: it opens the list, writes the `$ref` of the
 * one chosen, or saves the schema on screen as a new model and leaves its `$ref`.
 */
export function UseModelButton({ editorOf, onChange, text }: UseModelButtonProps) {
    const messages = useMessages('models');
    const workspaceId = useShellStore((state) => state.activeWorkspaceId);
    const { towardEditor } = useEditorRailSide();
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
            <PopoverTrigger>
                <EditorRailButton icon="model" label={messages('useModel')} />
            </PopoverTrigger>
            <PopoverPanel
                label={messages('useModel')}
                onCloseFocus={closed}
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
