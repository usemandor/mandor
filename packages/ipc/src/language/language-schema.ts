import { z } from 'zod';

import { INTERFACE_LANGUAGES } from '@mandor/schema';

/**
 * The languages the interface ships with, read from the table that offers them. Whoever in main
 * speaks to the user (the menu, a report) is told the language in exactly these.
 */
export const languageSchema = z.enum(INTERFACE_LANGUAGES.map(({ code }) => code));
