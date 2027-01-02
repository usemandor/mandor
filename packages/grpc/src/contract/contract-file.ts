/** One `.proto` source, by the path other files import it with. */
export type ContractFile = {
    path: string;
    text: string;
};
