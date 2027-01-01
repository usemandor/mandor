import { CURL_TEXT_MAX } from '@mandor/ipc';
import { curlCommandFrom, grpcurlCommandFrom } from '@mandor/schema';

/** Only saves a trip: main reads the text and decides whether it is a command. */
export function looksLikeCurl(text: string): boolean {
    return text.length <= CURL_TEXT_MAX && curlCommandFrom(text) !== null;
}

/** The same for grpcurl, whose commands say a gRPC call. */
export function looksLikeGrpcurl(text: string): boolean {
    return text.length <= CURL_TEXT_MAX && grpcurlCommandFrom(text) !== null;
}

/** Whether the text is worth asking main about: it runs curl or grpcurl. */
export function looksLikeCommand(text: string): boolean {
    return looksLikeCurl(text) || looksLikeGrpcurl(text);
}
