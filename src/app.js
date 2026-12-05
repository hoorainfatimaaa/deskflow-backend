const express = require('express');
const requestLogger = require('./middlewares/requestContext');
const { notFoundHandler, errorHandler } = require('./middlewares/errorHandler');
const healthRoutes = require('./routes/health.routes');
const path = require('path');

const app = express();

app.disable('x-powered-by');
app.set('trust proxy', true);
app.use(requestLogger);
app.use(express.json({ limit: '1mb' }));
app.use(express.static(path.join(__dirname, '..', 'public')));

app.use('/health', healthRoutes);
const apiRoutes = require('./routes');

app.use('/api/v1', apiRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;