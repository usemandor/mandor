import { ImportDialogAction } from '@mandor/exchange';

import { CurlImportField } from '../features/requests/index.js';

/**
 * Importing is Sync's door in the header of the collections: the dialog is shared and the formats
 * are Sync's. A curl command pasted there skips the documents and opens as a request saved
 * nowhere yet.
 */
export function SyncImportAction() {
    return (
        <ImportDialogAction
            formats={['OpenAPI', 'Postman', 'Insomnia', 'Bruno', 'HAR']}
            scope="collection"
        >
            <CurlImportField />
        </ImportDialogAction>
    );
}
