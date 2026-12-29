const defaultActionBytes = 1024 * 1024;

// Each of 200 items can carry 7,735 text units (up to six bytes per JSON escape),
// two 2,048-unit UTF-8 links, 48 service IDs and 64 sequence numbers. Allow framing too.
export const plannerActionBytes = 12 * defaultActionBytes;

export async function exceedsActionLimit(request: Request, options: { planner: boolean }) {
  const limit =
    options.planner && request.headers.has('next-action') ? plannerActionBytes : defaultActionBytes;
  const length = request.headers.get('content-length');
  if (length !== null) {
    return Number(length) > limit;
  }
  // Next replays the proxy's copy of the body even for chunked requests.
  let bytes = 0;
  if (request.body) {
    for await (const chunk of request.body) {
      bytes += chunk.byteLength;
      if (bytes > limit) {
        return true;
      }
    }
  }
  return false;
}
