import { useMessages } from '@mandor/i18n';
import { EmptyAction } from '@mandor/ui';

import { ModelPickerPopover, type ModelPickerPopoverProps } from './ModelPickerPopover.js';

type UseModelActionProps = Pick<ModelPickerPopoverProps, 'editorOf' | 'onChange'>;

/**
 * The same choice where there is no schema yet, as one more thing an empty view offers: the
 * model chosen is the whole schema, and there is nothing to save as one.
 */
export function UseModelAction(props: UseModelActionProps) {
    const messages = useMessages('models');

    return (
        <ModelPickerPopover {...props} text="">
            <EmptyAction icon="model">{messages('useModel')}</EmptyAction>
        </ModelPickerPopover>
    );
}
