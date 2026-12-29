declare global {
    // The platform's list of the installed fonts, not yet in the types of the DOM. Only an
    // interface adds to the one the DOM declares.
    // eslint-disable-next-line @typescript-eslint/consistent-type-definitions
    interface Window {
        queryLocalFonts?: (() => Promise<readonly { family: string }[]>) | undefined;
    }
}

/**
 * The families installed on the machine, each once, in the order a reader looks them up. A
 * window that cannot ask, or is refused, has none to offer.
 */
export async function readSystemFamilies(): Promise<string[]> {
    try {
        const faces = (await window.queryLocalFonts?.()) ?? [];

        return [...new Set(faces.map(({ family }) => family))].sort((one, other) =>
            one.localeCompare(other),
        );
    } catch {
        return [];
    }
}
