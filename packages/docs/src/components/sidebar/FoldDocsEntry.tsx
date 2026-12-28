import { useMessages } from '@mandor/i18n';
import { FoldAllButton } from '@mandor/shell';

import { foldWorkspaceDocs } from '../../lib/fold-workspace-docs.js';

/** Closes every folder of the docs of the workspace at once, after what makes one. */
export function FoldDocsEntry() {
    const messages = useMessages('docs');

    return <FoldAllButton label={messages('foldDocs')} onFold={foldWorkspaceDocs} />;
}
