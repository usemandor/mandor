/**
 * What names the workspace a document makes: the folder its first file sits in, among those
 * picked, or else what the document calls itself. The window and the CLI say the same.
 */
export function batchName(files: readonly { path: string }[], documentName: string): string {
    const [folder = '', ...rest] = (files[0]?.path ?? '').split('/');

    return rest.length > 0 ? folder : documentName;
}
