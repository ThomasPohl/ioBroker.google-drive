/**
 * Turns a Google API error into an Error with a readable message.
 *
 * @param operation what the adapter tried, e.g. "Error while uploading file"
 * @param error the error thrown by the Google client
 */
export function wrapGoogleError(operation: string, error: any): Error {
    const message =
        error && typeof error === 'object' && 'message' in error
            ? String(error.message)
            : String(error ?? 'Unknown error');
    return new Error(`${operation}: ${message}`);
}
