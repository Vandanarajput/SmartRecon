/**
 * Async route wrapper.
 *
 * Express 4 catches errors thrown synchronously in a handler, but a rejected promise
 * from an async handler escapes and hangs the request instead. Wrapping every async
 * route in this forwards the rejection to the error middleware, so controllers can use
 * plain async/await with no try/catch.
 */
export function asyncHandler(handler) {
  return (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
}
