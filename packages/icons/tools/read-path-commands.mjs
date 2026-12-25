/** How many numbers each path command takes. */
const ARITY = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 };

const LETTER = /[\s,]*([MmLlHhVvCcSsQqTtAaZz])/uy;
const NUMBER = /[\s,]*([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)/uy;
// The two flags of an arc may be glued to each other and to what follows: "0 01.5".
const FLAG = /[\s,]*([01])/uy;

function read(pattern, cursor) {
    pattern.lastIndex = cursor.at;

    const match = pattern.exec(cursor.d);

    if (match === null) {
        return undefined;
    }

    cursor.at = pattern.lastIndex;

    return match[1];
}

function readValues(letter, cursor) {
    const upper = letter.toUpperCase();

    return Array.from({ length: ARITY[upper] }, (_, index) => {
        const isFlag = upper === 'A' && (index === 3 || index === 4);
        const value = read(isFlag ? FLAG : NUMBER, cursor);

        if (value === undefined) {
            throw new Error(`path data cut short at ${String(cursor.at)}: ${cursor.d}`);
        }

        return Number(value);
    });
}

/** Pairs after a move are lines; every other command repeats itself. */
function repeatOf(letter) {
    return { M: 'L', m: 'l' }[letter] ?? letter;
}

/** Splits path data into its commands, one per set of numbers. */
export function readPathCommands(d) {
    const cursor = { d: d.trim(), at: 0 };
    const commands = [];
    let repeated;

    while (cursor.at < cursor.d.length) {
        const letter = read(LETTER, cursor) ?? repeated;

        if (letter === undefined) {
            throw new Error(`path data does not start with a command: ${d}`);
        }

        commands.push({ letter, values: readValues(letter, cursor) });
        repeated = repeatOf(letter);
    }

    return commands;
}
