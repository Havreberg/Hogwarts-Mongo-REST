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

test('POST /api/books/:id/borrow borrows an available book atomically', async () => {
  const book = await Book.create({ title: 'Advanced Potion-Making', author: 'Libatius Borage' });

  const response = await request(app)
    .post(`/api/books/${book.id}/borrow`)
    .send({ studentName: '  Hermione Granger  ' });

  assert.equal(response.status, 200);
  assert.equal(response.body.status, 'borrowed');
  assert.equal(response.body.borrowedBy, 'Hermione Granger');
  assert.notEqual(response.body.borrowedAt, null);

  const storedBook = await Book.findById(book.id);
  assert.equal(storedBook.status, 'borrowed');
  assert.equal(storedBook.borrowedBy, 'Hermione Granger');
  assert.notEqual(storedBook.borrowedAt, null);
});

test('POST /api/books/:id/borrow returns 409 without overwriting an existing loan', async () => {
  const loanDate = new Date('2026-11-30T12:00:00.000Z');
  const book = await Book.create({
    title: 'Hogwarts: A History',
    author: 'Bathilda Bagshot',
    status: 'borrowed',
    borrowedBy: 'Harry Potter',
    borrowedAt: loanDate,
  });

  const response = await request(app)
    .post(`/api/books/${book.id}/borrow`)
    .send({ studentName: 'Hermione Granger' });

  assert.equal(response.status, 409);
  assert.equal(response.body.error.code, 'BOOK_ALREADY_BORROWED');

  const storedBook = await Book.findById(book.id);
  assert.equal(storedBook.borrowedBy, 'Harry Potter');
  assert.equal(storedBook.borrowedAt.toISOString(), loanDate.toISOString());
});

test('POST /api/books/:id/borrow returns 404 for an unknown valid ObjectId', async () => {
  const unknownId = new mongoose.Types.ObjectId().toString();

  const response = await request(app)
    .post(`/api/books/${unknownId}/borrow`)
    .send({ studentName: 'Hermione Granger' });

  assert.equal(response.status, 404);
  assert.equal(response.body.error.code, 'BOOK_NOT_FOUND');
});

test('POST /api/books/:id/borrow rejects invalid identifiers before the controller', async () => {
  const response = await request(app)
    .post('/api/books/not-an-object-id/borrow')
    .send({ studentName: 'Hermione Granger' });

  assert.equal(response.status, 400);
  assert.equal(response.body.error.code, 'VALIDATION_ERROR');
  assert.equal(await Book.countDocuments(), 0);
});

test('POST /api/books/:id/borrow rejects invalid student names and unknown fields', async () => {
  const book = await Book.create({ title: 'The Standard Book of Spells', author: 'Miranda Goshawk' });
  const invalidBodies = [
    {},
    { studentName: '' },
    { studentName: '   ' },
    { studentName: 42 },
    { studentName: 'Hermione Granger', unexpected: true },
  ];

  for (const body of invalidBodies) {
    const response = await request(app).post(`/api/books/${book.id}/borrow`).send(body);
    assert.equal(response.status, 400);
    assert.equal(response.body.error.code, 'VALIDATION_ERROR');
  }

  const storedBook = await Book.findById(book.id);
  assert.equal(storedBook.status, 'available');
  assert.equal(storedBook.borrowedBy, null);
  assert.equal(storedBook.borrowedAt, null);
});

test('concurrent borrow requests allow only one successful loan across repeated runs', async () => {
  for (let index = 0; index < 10; index += 1) {
    const book = await Book.create({
      title: `Quidditch Through the Ages ${index}`,
      author: 'Kennilworthy Whisp',
    });

    const responses = await Promise.all([
      request(app).post(`/api/books/${book.id}/borrow`).send({ studentName: 'Harry Potter' }),
      request(app).post(`/api/books/${book.id}/borrow`).send({ studentName: 'Hermione Granger' }),
    ]);

    assert.deepEqual(responses.map((response) => response.status).sort(), [200, 409]);

    const storedBook = await Book.findById(book.id);
    assert.equal(storedBook.status, 'borrowed');
    assert.equal(['Harry Potter', 'Hermione Granger'].includes(storedBook.borrowedBy), true);
    assert.notEqual(storedBook.borrowedAt, null);
  }
});

test('POST /api/books/:id/return returns a borrowed book to the library', async () => {
  const book = await Book.create({
    title: 'Advanced Potion-Making',
    author: 'Libatius Borage',
    status: 'borrowed',
    borrowedBy: 'Hermione Granger',
    borrowedAt: new Date('2026-11-30T12:00:00.000Z'),
  });

  const response = await request(app).post(`/api/books/${book.id}/return`);

  assert.equal(response.status, 200);
  assert.equal(response.body.status, 'available');
  assert.equal(response.body.borrowedBy, null);
  assert.equal(response.body.borrowedAt, null);

  const storedBook = await Book.findById(book.id);
  assert.equal(storedBook.status, 'available');
  assert.equal(storedBook.borrowedBy, null);
  assert.equal(storedBook.borrowedAt, null);
});

test('POST /api/books/:id/return rejects an already available book', async () => {
  const book = await Book.create({ title: 'Hogwarts: A History', author: 'Bathilda Bagshot' });

  const response = await request(app).post(`/api/books/${book.id}/return`);

  assert.equal(response.status, 409);
  assert.equal(response.body.error.code, 'BOOK_ALREADY_AVAILABLE');

  const storedBook = await Book.findById(book.id);
  assert.equal(storedBook.status, 'available');
  assert.equal(storedBook.borrowedBy, null);
  assert.equal(storedBook.borrowedAt, null);
});

test('POST /api/books/:id/return handles unknown and invalid book identifiers', async () => {
  const unknownId = new mongoose.Types.ObjectId().toString();
  const unknownResponse = await request(app).post(`/api/books/${unknownId}/return`);
  const invalidResponse = await request(app).post('/api/books/not-an-object-id/return');

  assert.equal(unknownResponse.status, 404);
  assert.equal(unknownResponse.body.error.code, 'BOOK_NOT_FOUND');
  assert.equal(invalidResponse.status, 400);
  assert.equal(invalidResponse.body.error.code, 'VALIDATION_ERROR');
});

test('a returned book can be borrowed again', async () => {
  const book = await Book.create({
    title: 'The Standard Book of Spells',
    author: 'Miranda Goshawk',
    status: 'borrowed',
    borrowedBy: 'Harry Potter',
    borrowedAt: new Date('2026-11-30T12:00:00.000Z'),
  });

  const returnResponse = await request(app).post(`/api/books/${book.id}/return`);
  const borrowResponse = await request(app)
    .post(`/api/books/${book.id}/borrow`)
    .send({ studentName: 'Hermione Granger' });

  assert.equal(returnResponse.status, 200);
  assert.equal(borrowResponse.status, 200);
  assert.equal(borrowResponse.body.status, 'borrowed');
  assert.equal(borrowResponse.body.borrowedBy, 'Hermione Granger');
  assert.notEqual(borrowResponse.body.borrowedAt, null);
});

test('DELETE /api/books/:id permanently deletes an available book', async () => {
  const book = await Book.create({ title: 'Advanced Potion-Making', author: 'Libatius Borage' });

  const response = await request(app).delete(`/api/books/${book.id}`);

  assert.equal(response.status, 200);
  assert.deepEqual(response.body, { message: 'Book deleted.', id: book.id });
  assert.equal(await Book.findById(book.id), null);

  const booksResponse = await request(app).get('/api/books');
  assert.deepEqual(booksResponse.body, []);
});

test('DELETE /api/books/:id rejects a borrowed book without changing its loan', async () => {
  const loanDate = new Date('2026-12-01T12:00:00.000Z');
  const book = await Book.create({
    title: 'Hogwarts: A History',
    author: 'Bathilda Bagshot',
    status: 'borrowed',
    borrowedBy: 'Hermione Granger',
    borrowedAt: loanDate,
  });

  const response = await request(app).delete(`/api/books/${book.id}`);

  assert.equal(response.status, 409);
  assert.equal(response.body.error.code, 'BOOK_CURRENTLY_BORROWED');

  const storedBook = await Book.findById(book.id);
  assert.equal(storedBook.status, 'borrowed');
  assert.equal(storedBook.borrowedBy, 'Hermione Granger');
  assert.equal(storedBook.borrowedAt.toISOString(), loanDate.toISOString());
});

test('DELETE /api/books/:id handles unknown, invalid, and repeated deletions', async () => {
  const unknownId = new mongoose.Types.ObjectId().toString();
  const unknownResponse = await request(app).delete(`/api/books/${unknownId}`);
  const invalidResponse = await request(app).delete('/api/books/not-an-object-id');
  const book = await Book.create({ title: 'The Standard Book of Spells', author: 'Miranda Goshawk' });
  const firstDelete = await request(app).delete(`/api/books/${book.id}`);
  const secondDelete = await request(app).delete(`/api/books/${book.id}`);

  assert.equal(unknownResponse.status, 404);
  assert.equal(unknownResponse.body.error.code, 'BOOK_NOT_FOUND');
  assert.equal(invalidResponse.status, 400);
  assert.equal(invalidResponse.body.error.code, 'VALIDATION_ERROR');
  assert.equal(firstDelete.status, 200);
  assert.equal(secondDelete.status, 404);
  assert.equal(secondDelete.body.error.code, 'BOOK_NOT_FOUND');
});

test('concurrent deletion and borrowing cannot both succeed', async () => {
  const book = await Book.create({ title: 'Quidditch Through the Ages', author: 'Kennilworthy Whisp' });

  const [deleteResponse, borrowResponse] = await Promise.all([
    request(app).delete(`/api/books/${book.id}`),
    request(app).post(`/api/books/${book.id}/borrow`).send({ studentName: 'Harry Potter' }),
  ]);

  const successfulRequests = [deleteResponse.status, borrowResponse.status]
    .filter((status) => status === 200);
  assert.equal(successfulRequests.length, 1);

  const storedBook = await Book.findById(book.id);
  if (deleteResponse.status === 200) {
    assert.equal(borrowResponse.status, 404);
    assert.equal(storedBook, null);
  } else {
    assert.equal(deleteResponse.status, 409);
    assert.equal(borrowResponse.status, 200);
    assert.equal(storedBook.status, 'borrowed');
    assert.equal(storedBook.borrowedBy, 'Harry Potter');
  }
});
