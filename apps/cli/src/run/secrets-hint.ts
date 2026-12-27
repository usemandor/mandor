const WHY =
    'A destination that `variables` or a script moved gets no secret, and neither does a field a script wrote: they went as `{{name}}`. For another address, write an environment with that address and';

/** What is told beside the names of the secrets that stayed, by an agent and by a terminal. */
export const TOOL_SECRETS_HINT = `${WHY} pass it as "environment".`;

export const RUN_SECRETS_HINT = `${WHY} pass --env.`;
