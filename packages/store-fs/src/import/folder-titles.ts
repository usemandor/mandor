/** The titles of the folders a document files something under; what is no such list is the top. */
export function folderTitles(value: unknown): string[] {
    return Array.isArray(value) ? value.filter((title) => typeof title === 'string') : [];
}
