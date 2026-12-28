/** The name of a file a command names, without where it is. */
export function fileNameOf(path: string): string {
    return path.replace(/^.*[\\/]/su, '');
}
