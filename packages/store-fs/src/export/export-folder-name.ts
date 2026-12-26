/** What Windows takes in no name. */
const FORBIDDEN = /[<>:"/\\|?*\p{Cc}]/u;

/** The devices of Windows: the name before the first dot is what names one. */
const DEVICE = /^(?:con|prn|aux|nul|com[\d¹²³]|lpt[\d¹²³])$/iu;

/** A file system takes 255 bytes of a name; the rest is for the number of a taken one. */
const NAME_BYTES = 250;

/**
 * The name of the folder an export makes, as the workspace or collection reads: case, spaces and
 * accents stay. A space takes the place of what Windows does not allow, so `Pagos/Cobros` is
 * still two words, and a name left empty by that is the fallback.
 */
export function exportFolderName(name: string, fallback: string): string {
    const words = name.split(FORBIDDEN).map((part) => part.trim());
    const kept = withoutTail(cutToFit(words.filter((word) => word !== '').join(' ')));

    return kept === '' ? fallback : aside(kept);
}

/** Windows drops the dots and spaces a name ends in: asked for with them, it is another name. */
function withoutTail(name: string): string {
    let end = name.length;

    while (end > 0 && (name[end - 1] === '.' || name[end - 1] === ' ')) {
        end -= 1;
    }

    return name.slice(0, end);
}

function cutToFit(name: string): string {
    let bytes = 0;
    let kept = '';

    for (const letter of name) {
        bytes += Buffer.byteLength(letter);

        if (bytes > NAME_BYTES) {
            break;
        }

        kept += letter;
    }

    return kept;
}

/** `CON` and `com1.backup` are devices to Windows: an underscore makes them names. */
function aside(name: string): string {
    const [stem = '', ...rest] = name.split('.');
    const bare = stem.trimEnd();

    return DEVICE.test(bare) ? [`${bare}_`, ...rest].join('.') : name;
}
