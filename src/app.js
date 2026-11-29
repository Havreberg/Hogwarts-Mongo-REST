const express = require('express');
const mongoose = require('mongoose');
const bookRoutes = require('./routes/bookRoutes');
const notFound = require('./middleware/notFound');
const errorHandler = require('./middleware/errorHandler');

const app = express();

app.use(express.json());

app.get('/health', (_request, response) => {
  const databaseAvailable = mongoose.connection.readyState === mongoose.STATES.connected;

  response.status(databaseAvailable ? 200 : 503).json({
    status: databaseAvailable ? 'ok' : 'unavailable',
    database: databaseAvailable ? 'connected' : 'disconnected',
  });
});

app.use('/api/books', bookRoutes);

app.use(notFound);
app.use(errorHandler);

module.exports = app;
