/**
 * Health check controller.
 *
 * Controllers deal only with the HTTP layer: read the request, shape the response.
 * They hold no business logic, which lives in services/.
 */

/** Reports that the process is up. Used by humans and by uptime monitors. */
export function getHealth(_req, res) {
  res.json({
    status: 'ok',
    uptimeSeconds: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  });
}
