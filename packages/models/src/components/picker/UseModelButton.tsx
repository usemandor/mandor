import { useMessages } from '@mandor/i18n';
import { EditorRailButton, useEditorRailSide } from '@mandor/ui';

import { ModelPickerPopover, type ModelPickerPopoverProps } from './ModelPickerPopover.js';

type UseModelButtonProps = Pick<ModelPickerPopoverProps, 'editorOf' | 'onChange' | 'text'>;

/** The button of a schema editor's rail that uses a model, opening toward the editor. */
export function UseModelButton(props: UseModelButtonProps) {
    const messages = useMessages('models');
    const { towardEditor } = useEditorRailSide();

    return (
        <ModelPickerPopover {...props} side={towardEditor}>
            <EditorRailButton icon="model" label={messages('useModel')} />
        </ModelPickerPopover>
    );
}
