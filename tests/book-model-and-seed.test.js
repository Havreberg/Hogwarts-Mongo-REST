const assert = require('node:assert/strict');
const { after, afterEach, before, test } = require('node:test');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

const Book = require('../src/models/bookModel');
const { createBook } = require('../src/repositories/bookRepository');
const { initialBooks, seedInitialBooks } = require('../scripts/seed');

let mongoServer;

before(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
  await Book.syncIndexes();
});

afterEach(async () => {
  await Book.deleteMany({});
});

after(async () => {
  await mongoose.disconnect();
  await mongoServer.stop();
});

test('a valid book is created with the expected defaults', async () => {
  const book = await createBook({
    title: '  Fantastic Beasts  ',
    author: '  Newt Scamander  ',
  });

  assert.equal(book.title, 'Fantastic Beasts');
  assert.equal(book.author, 'Newt Scamander');
  assert.equal(book.status, 'available');
  assert.equal(book.borrowedBy, null);
  assert.equal(book.borrowedAt, null);
});

test('a missing title is rejected', async () => {
  await assert.rejects(
    createBook({ author: 'Bathilda Bagshot' }),
    (error) => error.name === 'ValidationError' && Boolean(error.errors.title),
  );
});

test('a missing author is rejected', async () => {
  await assert.rejects(
    createBook({ title: 'Hogwarts: A History' }),
    (error) => error.name === 'ValidationError' && Boolean(error.errors.author),
  );
});

test('whitespace-only titles and authors are rejected', async () => {
  await assert.rejects(
    createBook({ title: '   ', author: 'Author' }),
    (error) => error.name === 'ValidationError' && Boolean(error.errors.title),
  );
  await assert.rejects(
    createBook({ title: 'Title', author: '   ' }),
    (error) => error.name === 'ValidationError' && Boolean(error.errors.author),
  );
});

test('an invalid book status is rejected', async () => {
  await assert.rejects(
    createBook({ title: 'The Tales of Beedle the Bard', author: 'Beedle', status: 'lost' }),
    (error) => error.name === 'ValidationError' && Boolean(error.errors.status),
  );
});

test('book status and loan fields must remain consistent', async () => {
  await assert.rejects(
    createBook({ title: 'The Tales of Beedle the Bard', author: 'Beedle', status: 'borrowed' }),
    (error) => error.name === 'ValidationError' && Boolean(error.errors.borrowedBy),
  );
  await assert.rejects(
    createBook({
      title: 'Fantastic Beasts',
      author: 'Newt Scamander',
      status: 'available',
      borrowedBy: 'Hermione Granger',
      borrowedAt: new Date(),
    }),
    (error) => error.name === 'ValidationError' && Boolean(error.errors.borrowedBy),
  );
});

test('repeated seeding does not create duplicates or overwrite loans', async () => {
  await seedInitialBooks();
  assert.equal(await Book.countDocuments(), initialBooks.length);

  const borrowedBook = await Book.findOneAndUpdate(
    { title: 'Hogwarts: A History', author: 'Bathilda Bagshot' },
    {
      status: 'borrowed',
      borrowedBy: 'Hermione Granger',
      borrowedAt: new Date('2026-11-29T12:00:00.000Z'),
    },
    { returnDocument: 'after' },
  );

  await seedInitialBooks();
  const afterSecondSeed = await Book.findById(borrowedBook.id);

  assert.equal(await Book.countDocuments(), initialBooks.length);
  assert.equal(afterSecondSeed.status, 'borrowed');
  assert.notEqual(afterSecondSeed.borrowedBy, null);
  assert.equal(afterSecondSeed.borrowedAt.toISOString(), '2026-11-29T12:00:00.000Z');
});

test('concurrent seed runs do not create duplicate books', async () => {
  await Promise.all([seedInitialBooks(), seedInitialBooks()]);

  assert.equal(await Book.countDocuments(), initialBooks.length);
});
