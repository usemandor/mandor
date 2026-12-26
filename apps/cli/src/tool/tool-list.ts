import type { ListedTool } from './tool-catalog.js';

const HEAD = `Tools of "mandor mcp". Run one with its JSON: mandor tool <name> '<json>'
Read what one takes: mandor tool <name> --help
`;

/** Every tool, one a line: its name and what it does, marked when it needs a flag to run. */
export function toolList(tools: readonly ListedTool[]): string {
    const width = Math.max(...tools.map(({ name }) => name.length));
    const lines = tools.map(({ name, title, requires }) => {
        const needs = requires === null ? '' : ` (needs ${requires})`;

        return `  ${name.padEnd(width)}  ${title ?? ''}${needs}`;
    });

    return `${HEAD}\n${lines.join('\n')}\n`;
}
