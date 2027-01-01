import type { GrpcBlock, RequestSettingsOverrides } from '@mandor/schema';

/** A request with every template resolved and every secret already replaced. */
export type SnippetRequest = {
    method: string;
    url: string;
    headers: [string, string][];
    body: SnippetBody;
    /** What a gRPC call says beside its message, which is the body. */
    call?: Omit<GrpcBlock, 'definition' | 'message'> | undefined;
};

export type SnippetBody =
    | { type: 'none' }
    | { type: 'text'; contentType: string; text: string }
    | { type: 'urlencoded'; fields: [string, string][] }
    | {
          type: 'form';
          fields: {
              name: string;
              value: string;
              kind: 'text' | 'file';
              contentType?: string | undefined;
          }[];
      };

/** One header of a request: its name and its value. */
export type SnippetHeader = [string, string];

/** The body of one type. */
export type SnippetBodyOf<T extends SnippetBody['type']> = Extract<SnippetBody, { type: T }>;

/** One field of a multipart form. */
export type SnippetFormField = SnippetBodyOf<'form'>['fields'][number];

/** What the request set of its own about the wire; what it left to the app goes unsaid. */
export type SnippetSettings = Pick<
    RequestSettingsOverrides,
    'followRedirects' | 'keepMethodOnRedirect' | 'maxRedirects' | 'timeoutMs' | 'validateTls'
>;
