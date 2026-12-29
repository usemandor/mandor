import { useMessages } from '@mandor/i18n';
import type { AbsentModel, ModelCaller } from '@mandor/interop-core';

/** How many missing models, and callers of each, are named before the rest are only counted. */
const NAMED = 3;

type ExportMissingModelsProps = {
    missing: readonly AbsentModel[];
};

/**
 * The models what leaves calls and the workspace does not have: the export goes on, but whoever
 * reads the file will not find them. A caller goes by its name, never by its route.
 */
export function ExportMissingModels({ missing }: ExportMissingModelsProps) {
    const messages = useMessages('export');
    const more = missing.length - NAMED;

    if (missing.length === 0) {
        return null;
    }

    function toldCallers(callers: readonly ModelCaller[]): string {
        const names = callers.map(({ model, path }) => {
            const name = path.at(-1) ?? '';

            return model ? messages('missingModelCaller', { name }) : name;
        });
        const once = [...new Set(names)];
        const rest = once.length - NAMED;
        const said = once.slice(0, NAMED).join(', ');

        return rest > 0 ? `${said} +${String(rest)}` : said;
    }

    return (
        <div
            className="shrink-0 pt-pad-control text-sm text-text-warning"
            data-part="export-missing-models"
        >
            {missing.slice(0, NAMED).map(({ callers, name }) => (
                <p key={name}>
                    {messages('missingModel', { name, callers: toldCallers(callers) })}
                </p>
            ))}
            <ExportMissingRest count={more} />
            <p>{messages('missingModelsWritten')}</p>
        </div>
    );
}

/** How many missing models are not named above. */
function ExportMissingRest({ count }: { count: number }) {
    const messages = useMessages('export');

    if (count <= 0) {
        return null;
    }

    return <p>{messages('missingModelsMore', { count: String(count) })}</p>;
}
