const { ZodError } = require('zod');
const logger = require('../utils/logger');

function notFoundHandler(req, res) {
  res.status(404).json({
    error: {
      code: 'NOT_FOUND',
      message: `Route ${req.method} ${req.originalUrl} not found`,
      details: null,
      correlationId: req.id,
    },
  });
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  let status = err.statusCode || 500;
  let code = err.code || 'INTERNAL_ERROR';
  let message = err.message || 'Something went wrong';
  let details = err.details || null;

  if (err instanceof ZodError) {
    status = 400;
    code = 'VALIDATION_ERROR';
    message = 'Invalid input';
    details = err.issues.map((i) => ({ path: i.path.join('.'), message: i.message }));
  } else if (err.type === 'entity.parse.failed') {
    status = 400;
    code = 'INVALID_JSON';
    message = 'Malformed JSON body';
  } else if (err.name === 'CastError') {
    status = 404;
    code = 'NOT_FOUND';
    message = 'Resource not found';
  } else if (err.code === 11000) {
    status = 409;
    code = 'DUPLICATE';
    message = 'Duplicate value';
    details = err.keyValue || null;
  }

  if (status >= 500) {
    req.log.error({ err }, 'unhandled error');
    message = 'Internal server error';
    details = null;
  }

  res.status(status).json({
    error: { code, message, details, correlationId: req.id },
  });
}

module.exports = { notFoundHandler, errorHandler };