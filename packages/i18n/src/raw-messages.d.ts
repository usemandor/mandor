/** A file of messages taken as its text, which the bundler answers `?raw` with. */
declare module '*.json?raw' {
    const text: string;

    // The bundler answers with a default export: the shape is its, not ours.
    // eslint-disable-next-line no-restricted-syntax
    export default text;
}
