import { createLatestReadPerKey } from '@mandor/shell';

/**
 * Takes the turn of one text on screen, a doc by its resource and the words of a group by their
 * key, and answers whether it is still the last one taken. A read takes it as it is asked, and so
 * does whatever puts a newer text on screen, so an answer that was overtaken is dropped instead of
 * drawn over what was typed since.
 */
export const takeReadTurn = createLatestReadPerKey();
