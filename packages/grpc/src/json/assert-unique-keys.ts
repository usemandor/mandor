import { MessageError } from './message-error.js';

/** Strings, and the three marks that say where a key is and which object owns it. */
const TOKEN = /"(?:\\.|[^"\\])*"|[{}:]/g;

type Reading = {
    scopes: Set<string>[];
    held: string;
};

const STEPS: Readonly<Record<string, (reading: Reading) => void>> = {
    '{': (reading) => reading.scopes.push(new Set()),
    '}': (reading) => reading.scopes.pop(),
    ':': claimKey,
};

/** `JSON.parse` keeps the last of two equal keys and says nothing. Text already parsed. */
export function assertUniqueKeys(text: string): void {
    const reading: Reading = { scopes: [], held: '' };

    for (const [token] of text.matchAll(TOKEN)) {
        const step = STEPS[token];

        if (step === undefined) {
            reading.held = token;
        } else {
            step(reading);
        }
    }
}

function claimKey(reading: Reading): void {
    const key = JSON.parse(reading.held) as string;

    // The innermost object, which is there: a colon only comes inside one.
    for (const scope of reading.scopes.slice(-1)) {
        if (scope.has(key)) {
            throw new MessageError([], `the key ${reading.held} is written twice in one object`);
        }

        scope.add(key);
    }
}
