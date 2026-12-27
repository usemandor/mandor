import en from './lang/en/requests.json';
import es from './lang/es/requests.json';

/**
 * The names the app gives a saved example on its own, in every language it speaks: nobody wrote
 * them, so an export never takes one for what an answer is. A workspace keeps the one of the
 * language it was saved in.
 */
export const GIVEN_EXAMPLE_NAMES: readonly string[] = [en.newExample, es.newExample];
