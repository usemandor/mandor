import { z } from 'zod';

import { responseCookieSchema } from './http-response.js';
import { responseHeaderSchema } from './response-header.js';

/** What an answer says besides its name: the same in an example and in a shared response. */
export const responseHead = {
    status: z.string(),
    contentType: z.string(),
    body: z.string(),
    description: z.string().optional(),
    responseDescription: z.string().optional(),
    headers: z.array(responseHeaderSchema).optional(),
    cookies: z.array(responseCookieSchema).optional(),
};
