// Event dispatch ignores return values. Send unexpected rejections from
// asynchronous event handlers to the browser's error reporting.
function reportAsyncEventFailure(work: Promise<unknown> | undefined): void {
  work?.catch((error: unknown) => {
    globalThis.reportError(error);
  });
}

export { reportAsyncEventFailure };
