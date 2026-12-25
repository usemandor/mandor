import { DisabledControlTooltip } from '../tooltip/DisabledControlTooltip.js';
import { EditableLine, type EditableLineProps } from './EditableLine.js';
import { FieldBox, type FieldVariant } from './FieldBox.js';
import { useFieldWiring } from './field-wiring.js';

/** What the box hands to its line as it came. */
type LineProps = Pick<
    EditableLineProps,
    | 'activeDescendant'
    | 'controls'
    | 'editableRef'
    | 'label'
    | 'onKeyDown'
    | 'onLeave'
    | 'onPasteText'
    | 'onUndo'
    | 'onValueChange'
    | 'placeholder'
    | 'segments'
    | 'value'
>;

type InputProps = LineProps & {
    className?: string | undefined;
    describedBy?: string | undefined;
    disabled?: boolean | undefined;
    disabledReason?: string | undefined;
    id?: string | undefined;
    invalid?: boolean | undefined;
    /** The unit the value is read in, written inside the box and never editable. */
    unit?: string | undefined;
    variant?: FieldVariant | undefined;
};

/**
 * One line of text, in the box that belongs to it.
 *
 * The field is the box and the line, and nothing else: there is no slot on either side. A field
 * that carried one would be as many fields as things callers thought to put in it, each with its
 * own spacing and its own answer to what a click on that spot does. When a field needs a glyph
 * the glyph is part of the field — see `SearchInput` — and it is written here, once, in the
 * component that owns it.
 *
 * Inside a `Field` the id, the message and the invalid state come from it; handed props win.
 */
export function Input({
    activeDescendant,
    className,
    controls,
    describedBy,
    disabled = false,
    disabledReason,
    editableRef,
    id,
    invalid,
    label,
    onValueChange,
    onKeyDown,
    onLeave,
    onPasteText,
    onUndo,
    placeholder,
    segments,
    unit,
    value,
    variant = 'text',
}: InputProps) {
    const wiring = useFieldWiring({ describedBy, id, invalid });

    return (
        <DisabledControlTooltip reason={disabled ? disabledReason : undefined}>
            <FieldBox
                className={className}
                disabled={disabled}
                invalid={wiring.invalid}
                variant={variant}
            >
                <EditableLine
                    activeDescendant={activeDescendant}
                    controls={controls}
                    describedBy={wiring.describedBy}
                    disabled={disabled}
                    editableRef={editableRef}
                    id={wiring.id}
                    invalid={wiring.invalid}
                    label={label}
                    onValueChange={onValueChange}
                    onKeyDown={onKeyDown}
                    onLeave={onLeave}
                    onPasteText={onPasteText}
                    onUndo={onUndo}
                    placeholder={placeholder}
                    segments={segments}
                    value={value}
                />
                <InputUnit unit={unit} />
            </FieldBox>
        </DisabledControlTooltip>
    );
}

function InputUnit({ unit }: { unit: InputProps['unit'] }) {
    if (unit === undefined) {
        return null;
    }

    return (
        <span aria-hidden="true" className="shrink-0 text-2xs text-text-secondary tabular">
            {unit}
        </span>
    );
}
