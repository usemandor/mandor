/** Files on their way to disk under a name, so what is typed in them waits for them. */
const landing = new Map<string, Promise<unknown>>();

/** Says the file of a resource is being made or renamed. */
export function landingModel(resource: string, written: Promise<unknown>): void {
    landing.set(resource, written);
}

/** Answers once the file of the resource is there to be written. */
export async function modelLanded(resource: string): Promise<void> {
    await landing.get(resource);
}
