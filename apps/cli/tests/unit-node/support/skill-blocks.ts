/** A call the skill shows: the tool, its input and, for one it shows refused, what it says. */
export type SkillCall = { tool: string; input: string; refused: string | null };

const BLOCK = /^```json(?<info>[^\n]*)\n(?<input>[\s\S]*?)^```\n/gmu;
const REFUSAL = /^\n```text\n(?<said>[\s\S]*?)\n```\n/u;

/** What a block shown with `fails` says after it; empty when the skill forgot to say it. */
function refusalAfter(text: string): string {
    return REFUSAL.exec(text)?.groups?.['said']?.trim() ?? '';
}

function callOf(text: string, block: RegExpMatchArray): SkillCall {
    const { info = '', input = '' } = block.groups ?? {};
    const [tool = '', mark] = info.trim().split(' ');
    const after = text.slice((block.index ?? 0) + block[0].length);

    return { tool, input, refused: mark === 'fails' ? refusalAfter(after) : null };
}

/** Every block of JSON of a file of the skill, in the order it is read. */
export function skillCalls(text: string): SkillCall[] {
    return [...text.matchAll(BLOCK)].map((block) => callOf(text, block));
}
