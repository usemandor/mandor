import { commandFinder } from './command-line.js';

/**
 * The text from the word that runs curl on, or null when no line of the text runs it. The window
 * asks this to know a paste is a command, and main to start reading.
 */
export const curlCommandFrom = commandFinder('curl');
