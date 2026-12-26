import { focusLabelled } from './focus-labelled.js';

type FieldLabelProps = {
    className: string;
    htmlFor: string;
    label: string;
};

/** The name of a control: pressing it puts the focus there, whatever the control is made of. */
export function FieldLabel({ className, htmlFor, label }: FieldLabelProps) {
    return (
        <label
            className={className}
            data-part="field-name"
            htmlFor={htmlFor}
            onClick={() => {
                focusLabelled(htmlFor);
            }}
        >
            {label}
        </label>
    );
}
