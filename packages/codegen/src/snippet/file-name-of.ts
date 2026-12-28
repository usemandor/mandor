/** The name a file goes by in a form: the last segment of its path, on any system. */
export function fileNameOf(path: string): string {
    return path.slice(Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\')) + 1);
}

/** A name as the header of a part carries it: what would end it goes encoded, as browsers do. */
export function partNameOf(name: string): string {
    return name.replace(/["\r\n]/g, (char) => encodeURIComponent(char));
}
