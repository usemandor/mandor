import { useId, type PropsWithChildren } from 'react';

import { FieldWiringProvider } from './field-wiring.js';
import { FieldLabel } from './FieldLabel.js';

type FieldProps = PropsWithChildren<{
    help?: string | undefined;
    id: string;
    label: string;
}>;

/**
 * Binds the required label and the help message to the control written inside it.
 *
 * The wiring travels by context: the control reads the id and the message of the field it stands
 * in, so any control of this library is wired by being written inside — no prop is cloned onto
 * it after the fact, and a control that wants its own keeps it.
 */
export function Field({ children, help, id, label }: FieldProps) {
    const generatedId = useId();
    const helpId = help === undefined ? undefined : `${id}-${generatedId}`;

    return (
        <FieldWiringProvider value={{ describedBy: helpId, id }}>
            <div className="grid content-start gap-gap-tight" data-part="field">
                <FieldLabel className="text-sm text-text-primary" htmlFor={id} label={label} />
                {children}
                <FieldHelp help={help} id={helpId} />
            </div>
        </FieldWiringProvider>
    );
}

function FieldHelp({ help, id }: { help: FieldProps['help']; id: string | undefined }) {
    if (help === undefined) {
        return null;
    }

    return (
        <div className="text-xs text-text-secondary" id={id}>
            {help}
        </div>
    );
}
