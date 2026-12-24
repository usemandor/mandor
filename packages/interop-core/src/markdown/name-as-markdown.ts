/**
 * What a name would lose read as Markdown: marks of format, a link, a tag, an entity, and the `#`
 * at its end, which closes a heading. A `_` inside a word is none of them, and stays as it is.
 */
const SAID_AS_FORMAT =
    /[\\`*[\]<~]|(?<![\p{L}\p{N}])_|_(?![\p{L}\p{N}])|&(?=#?\w+;)|(?<=^|\s)#(?=#*$)/gu;

/** A name written in Markdown so it reads as it is: it is a name, not text with a format. */
export function nameAsMarkdown(name: string): string {
    return name.replace(SAID_AS_FORMAT, '\\$&');
}
