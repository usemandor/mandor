import { ImportDialogAction, type ImportPlace } from '@mandor/exchange';

type AsyncImportActionProps = { place?: ImportPlace | undefined };

/**
 * Importing is Async's door in the header of the collections: the dialog is shared and the format
 * is Async's.
 */
export function AsyncImportAction({ place }: AsyncImportActionProps) {
    return <ImportDialogAction formats={['AsyncAPI']} place={place} scope="collection" />;
}
