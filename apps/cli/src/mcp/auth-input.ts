import { agentAuthConfigSchema } from '@mandor/schema';

import { outlinedObject } from './outlined.js';

/** Every auth an agent may send, in one line each: what `agentAuthConfigSchema` takes. */
export const AUTH_OUTLINE =
    '{type: "none"} | {type: "basic"|"digest", username, password} | {type: "bearer", token, prefix?} | {type: "apikey", name, value, in: "header"|"query"|"cookie"|"subprotocol"} | {type: "awsv4", accessKeyId, secretAccessKey, region?, service?, sessionToken?} | {type: "oauth2-client-credentials", tokenUrl, clientId, clientSecret, clientAuth: "basic"|"body", scope?, audience?} | {type: "oauth2-code-pkce", authorizationUrl, tokenUrl, clientId, clientSecret?, scope?, redirectPort?} | {inherit: true}. Texts may hold {{variables}}.';

/** The auth of anything an agent writes. */
export const AUTH = outlinedObject(AUTH_OUTLINE, agentAuthConfigSchema);
