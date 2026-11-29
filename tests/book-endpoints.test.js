const assert = require('node:assert/strict');
const { after, afterEach, before, test } = require('node:test');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const request = require('supertest');

const app = require('../src/app');
const Book = require('../src/models/bookModel');

let mongoServer;

before(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
});

afterEach(async () => {
  await Book.deleteMany({});
});

after(async () => {
  await mongoose.disconnect();
  await mongoServer.stop();
});

test('GET /api/books returns an empty array when the library is empty', async () => {
  const response = await request(app).get('/api/books');

  assert.equal(response.status, 200);
  assert.deepEqual(response.body, []);
});

test('GET /api/books returns stored books', async () => {
  await Book.create({ title: 'Hogwarts: A History', author: 'Bathilda Bagshot' });

  const response = await request(app).get('/api/books');

  assert.equal(response.status, 200);
  assert.equal(response.body.length, 1);
  assert.equal(response.body[0].title, 'Hogwarts: A History');
});

test('POST /api/books creates and returns a normalized available book', async () => {
  const response = await request(app)
    .post('/api/books')
    .send({ title: '  Advanced Potion-Making  ', author: '  Libatius Borage  ' });

  assert.equal(response.status, 201);
  assert.equal(response.body.title, 'Advanced Potion-Making');
  assert.equal(response.body.author, 'Libatius Borage');
  assert.equal(response.body.status, 'available');
  assert.equal(response.body.borrowedBy, null);
  assert.equal(response.body.borrowedAt, null);
  assert.equal(await Book.countDocuments(), 1);
});

test('POST /api/books rejects invalid input before it creates a book', async () => {
  const response = await request(app)
    .post('/api/books')
    .send({ title: '   ', status: 'borrowed', unexpected: true });

  assert.equal(response.status, 400);
  assert.equal(response.body.error.code, 'VALIDATION_ERROR');
  assert.deepEqual(
    response.body.error.details.map((detail) => detail.field).sort(),
    ['author', 'status', 'title', 'unexpected'],
  );
  assert.equal(await Book.countDocuments(), 0);
});

test('POST /api/books rejects client-controlled loan fields', async () => {
  const response = await request(app)
    .post('/api/books')
    .send({
      title: 'The Standard Book of Spells',
      author: 'Miranda Goshawk',
      borrowedBy: '507f1f77bcf86cd799439011',
      borrowedAt: '2026-11-29T12:00:00.000Z',
    });

  assert.equal(response.status, 400);
  assert.deepEqual(
    response.body.error.details.map((detail) => detail.field).sort(),
    ['borrowedAt', 'borrowedBy'],
  );
  assert.equal(await Book.countDocuments(), 0);
});
