import type { DeclaredVariable } from '@mandor/graphql';
import { useMessages } from '@mandor/i18n';

type SheetVariablesProps = {
    variables: readonly DeclaredVariable[];
};

/** The variables the operation declares: name, type and what is written for each. */
export function SheetVariables({ variables }: SheetVariablesProps) {
    const sheet = useMessages('sheet');

    return (
        <ul aria-label={sheet('variables')} data-part="sheet-rows">
            {variables.map((variable) => (
                <li data-part="sheet-variable" key={variable.name}>
                    <span className="truncate font-mono text-text-warning">${variable.name}</span>
                    <span className="truncate font-mono text-text-success">{variable.type}</span>
                    <Written variable={variable} />
                </li>
            ))}
        </ul>
    );
}

/** What the variables of the item write; else, quieter, the default the document gives. */
function Written({ variable }: { variable: DeclaredVariable }) {
    if (variable.value === undefined) {
        return <span className="truncate font-mono text-text-secondary">{variable.fallback}</span>;
    }

    return <span className="truncate font-mono text-text-warning">{variable.value}</span>;
}
