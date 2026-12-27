import { schemaLines } from './schema-lines.js';
import type { ListedTool } from './tool-catalog.js';

/** The widest a line of prose is wrapped to, however wide the terminal is. */
const WIDEST = 100;

/** The text broken between words so no line passes `width`, each opened with `indent`. */
function wrapped(text: string, width: number, indent: string): string {
    const lines: string[] = [];
    let line = indent;

    for (const word of text.split(' ')) {
        if (line !== indent && line.length + word.length >= width) {
            lines.push(line);
            line = indent;
        }

        line += line === indent ? word : ` ${word}`;
    }

    return [...lines, line].join('\n');
}

/** A line of the schema wrapped to the width, keeping the indent it opens with. */
function fitted(line: string, width: number): string {
    const indent = /^ */u.exec(line)?.[0] ?? '';
    const text = line.slice(indent.length);

    return line.length <= width ? line : wrapped(text, width, indent);
}

/** What `mandor tool <name> --help` prints: what the tool does and what to hand it. */
export function toolHelp(tool: ListedTool, columns: number): string {
    const { name, title, description = '', inputSchema, requires } = tool;
    const width = Math.min(columns, WIDEST);
    const fields = schemaLines(inputSchema).map((line) => fitted(`  ${line}`, width));
    const input =
        fields.length === 0 ? 'Input: none.' : `Input, a JSON object:\n${fields.join('\n')}`;
    const needs = requires === null ? [] : [`Needs: ${requires}`];
    const parts = [`${name} - ${title ?? ''}`, wrapped(description, width, ''), ...needs, input];

    return `${parts.join('\n\n')}\n`;
}
