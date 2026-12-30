import { createLatestReadPerKey } from '@mandor/shell';

/**
 * Takes the turn of the text of one model on screen: a read takes it as it is asked, and so does
 * typing, so an answer that was overtaken is dropped instead of drawn over what was typed since.
 */
export const takeReadTurn = createLatestReadPerKey();
