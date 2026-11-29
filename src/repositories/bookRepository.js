const Book = require('../models/bookModel');

function createBook(bookData) {
  return Book.create(bookData);
}

function findBooks() {
  return Book.find().lean();
}

function upsertSeedBook(bookData) {
  return Book.findOneAndUpdate(
    { title: bookData.title, author: bookData.author },
    { $setOnInsert: bookData },
    {
      returnDocument: 'after',
      upsert: true,
      runValidators: true,
      setDefaultsOnInsert: true,
    },
  );
}

async function seedBooks(books) {
  return Promise.all(books.map(upsertSeedBook));
}

module.exports = { createBook, findBooks, upsertSeedBook, seedBooks };
