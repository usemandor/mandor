import { ImportDialogAction } from '@mandor/exchange';

/**
 * Importing is Async's door in the header of the collections: the dialog is shared and the format
 * is Async's.
 */
export function AsyncImportAction() {
    return <ImportDialogAction formats={['AsyncAPI']} scope="collection" />;
}
