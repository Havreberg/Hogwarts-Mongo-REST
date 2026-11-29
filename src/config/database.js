const mongoose = require('mongoose');

async function connectDatabase(uri) {
  if (!uri) {
    throw new Error('MONGODB_URI is not configured.');
  }

  await mongoose.connect(uri, {
    serverSelectionTimeoutMS: Number(process.env.MONGODB_SERVER_SELECTION_TIMEOUT_MS) || 5000,
  });

  console.info('Connected to MongoDB.');
}

async function disconnectDatabase() {
  if (mongoose.connection.readyState !== mongoose.STATES.disconnected) {
    await mongoose.disconnect();
    console.info('Disconnected from MongoDB.');
  }
}

module.exports = { connectDatabase, disconnectDatabase };
