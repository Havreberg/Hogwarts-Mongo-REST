const express = require('express');
const mongoose = require('mongoose');

const app = express();

app.use(express.json());

app.get('/health', (_request, response) => {
  const databaseAvailable = mongoose.connection.readyState === mongoose.STATES.connected;

  response.status(databaseAvailable ? 200 : 503).json({
    status: databaseAvailable ? 'ok' : 'unavailable',
    database: databaseAvailable ? 'connected' : 'disconnected',
  });
});

module.exports = app;
