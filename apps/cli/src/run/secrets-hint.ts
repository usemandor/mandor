const WHY =
    'A destination that `variables` or a script moved gets no secret, nor does a secret handed in `variables` reach an address no environment names, nor a field a script wrote: they went as `{{name}}`. For another address, write an environment with that address and';

/** A secret nothing gave a value is named the same way, and its way out is another. */
const NO_VALUE =
    'A secret with no value here went as `{{name}}` too: its value is read from MANDOR_VAR_<NAME>';

/** What is told beside the names of the secrets that stayed, by an agent and by a terminal. */
export const TOOL_SECRETS_HINT = `${WHY} pass it as "environment". ${NO_VALUE}, under --allow-secrets-env.`;

export const RUN_SECRETS_HINT = `${WHY} pass --env. ${NO_VALUE}.`;
