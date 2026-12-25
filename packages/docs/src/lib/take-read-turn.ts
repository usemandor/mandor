import { createLatestRead } from '@mandor/shell';

/** The turns of each text on screen: a doc by its resource, the words of a group by their key. */
const TURNS = new Map<string, () => () => boolean>();

/**
 * Takes the turn of one text, and answers whether it is still the last one taken. A read takes it
 * as it is asked, and so does whatever puts a newer text on screen, so an answer that was
 * overtaken is dropped instead of drawn over what was typed since.
 */
export function takeReadTurn(key: string): () => boolean {
    const turns = TURNS.get(key) ?? createLatestRead();

    TURNS.set(key, turns);

    return turns();
}
