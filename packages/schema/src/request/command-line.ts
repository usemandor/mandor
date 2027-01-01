// What people leave before the command when they copy it: a backtick, a prompt, sudo, a variable.
// All on the line of the command: a space that could be a line break would let every line of a
// long paste try every line after it, and a paste of blank lines would stop the window.
const SPACE = String.raw`[^\S\r\n\u2028\u2029]`;
const DECORATION = String.raw`(?:${SPACE}|\x60)*(?:[$>%#\u276f]${SPACE}+)?(?:sudo${SPACE}+)?(?:[A-Za-z_]\w*=\S*${SPACE}+)*`;

/**
 * The text from the word that runs a program on, whatever came before it, or null when no line of
 * the text runs it. The name may stand on its own or end a path that is between quotes.
 */
export function commandFinder(program: string): (text: string) => string | null {
    const command = String.raw`(?:['"][^'"\n]*[\\/]|\S*[\\/])?${program}(?:\.exe)?['"]?(?=\s|$|\x60)`;
    const line = new RegExp(`^${DECORATION}(?=${command})`, 'im');

    return (text) => {
        const found = line.exec(text);

        return found === null ? null : text.slice(found.index + found[0].length);
    };
}
