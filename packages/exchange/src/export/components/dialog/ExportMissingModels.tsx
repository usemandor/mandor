import { useLanguage, useMessages } from '@mandor/i18n';
import type { AbsentModel } from '@mandor/interop-core';

/** How many missing models are named before the rest are only counted. */
const NAMED = 3;

/** What is said of each kind of name that is called and not there. */
const WORDS = {
    models: 'missingModels',
    responses: 'missingResponses',
} as const;

type ExportMissingModelsProps = {
    missing: readonly AbsentModel[];
    of?: keyof typeof WORDS;
};

/**
 * The models, or shared responses, what leaves calls and the workspace does not have: the export
 * goes on, but whoever reads the file will not find them.
 */
export function ExportMissingModels({ missing, of = 'models' }: ExportMissingModelsProps) {
    const messages = useMessages('export');
    const language = useLanguage();
    const rest = missing.length - NAMED;

    if (missing.length === 0) {
        return null;
    }

    const named = missing.slice(0, NAMED).map(({ name }) => name);
    const told = rest > 0 ? [...named, messages('missingMore', { count: rest })] : named;

    return (
        <p
            className="shrink-0 px-pad-control pt-pad-control text-sm text-text-warning"
            data-part="export-missing"
        >
            {messages(WORDS[of], {
                count: missing.length,
                names: new Intl.ListFormat(language).format(told),
            })}
        </p>
    );
}
