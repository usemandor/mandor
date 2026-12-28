import type { DialectTable } from './dialect.js';
import { heldShaped, POSTMAN_SCOPES, postmanShaped } from './postman-dialect.js';

const SCOPES = [...POSTMAN_SCOPES, 'baseEnvironment'];

/** What a script of Insomnia names, and how `mandor.` writes it: the API of Postman, plus its base environment. */
export const INSOMNIA_DIALECT: DialectTable = {
    dialect: 'insomnia',
    roots: ['insomnia'],
    rules: postmanShaped('insomnia', SCOPES),
    held: heldShaped('insomnia', SCOPES),
};
