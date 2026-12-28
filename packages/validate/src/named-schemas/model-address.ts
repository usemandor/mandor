const PREFIX = 'mandor://model/';

/** The address a model goes by inside a resolved schema, when it declares none of its own. */
export function modelAddress(name: string): string {
    return `${PREFIX}${name}/`;
}

/** The address of a model on its own, or followed by a place inside it. */
const BARE = /mandor:\/\/model\/([\w.-]+)\/(?=$|#|\s)/gu;

/** A message of the checker with every address given here read back as the name of its model. */
export function namingModels(message: string): string {
    return message.replace(BARE, '$1').replaceAll(PREFIX, '');
}
