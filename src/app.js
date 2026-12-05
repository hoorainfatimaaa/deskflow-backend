const express = require('express');
const requestLogger = require('./middlewares/requestContext');
const { notFoundHandler, errorHandler } = require('./middlewares/errorHandler');
const healthRoutes = require('./routes/health.routes');

const app = express();

app.disable('x-powered-by');
app.set('trust proxy', true);
app.use(requestLogger);
app.use(express.json({ limit: '1mb' }));

app.use('/health', healthRoutes);

// /api/v1 routes get mounted here in the next steps

app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;