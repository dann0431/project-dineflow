function notFound(req, res) {
  res.status(404).json({ error: 'Route not found' });
}

function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);
  const status = err.status || err.statusCode || 500;
  const message = err.message || 'An unexpected server error occurred';
  if (status >= 500) console.error('API error:', err);
  return res.status(status).json({ error: message });
}

module.exports = { notFound, errorHandler };
