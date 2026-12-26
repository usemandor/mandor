import { CodeIcon } from '@mandor/icons';

import { cn } from '../../lib/cn.js';
import { EditableLine, type EditableLineProps } from './EditableLine.js';
import { FieldBox } from './FieldBox.js';

type CodeInputProps = Pick<
    EditableLineProps,
    'label' | 'onKeyDown' | 'onPasteText' | 'onValueChange' | 'placeholder' | 'value'
> & {
    className?: string | undefined;
};

/**
 * One line of code brought from somewhere else, a command copied from a terminal: a field like
 * any other, in the type of the editors and behind the glyph that says what it takes.
 */
export function CodeInput({
    className,
    label,
    onKeyDown,
    onPasteText,
    onValueChange,
    placeholder,
    value,
}: CodeInputProps) {
    return (
        <FieldBox
            className={cn('font-mono', className)}
            disabled={false}
            invalid={false}
            variant="text"
        >
            <CodeIcon size="sm" />
            <EditableLine
                disabled={false}
                invalid={false}
                label={label}
                onKeyDown={onKeyDown}
                onPasteText={onPasteText}
                onValueChange={onValueChange}
                placeholder={placeholder}
                value={value}
            />
        </FieldBox>
    );
}
