const Book = require('../models/bookModel');

function createBook(bookData) {
  return Book.create(bookData);
}

function findBooks() {
  return Book.find().lean();
}

function findBookById(id) {
  return Book.findById(id);
}

function borrowAvailableBook(id, studentName) {
  return Book.findOneAndUpdate(
    { _id: id, status: 'available' },
    {
      $set: {
        status: 'borrowed',
        borrowedBy: studentName,
        borrowedAt: new Date(),
      },
    },
    {
      returnDocument: 'after',
      runValidators: true,
    },
  );
}

function returnBorrowedBook(id) {
  return Book.findOneAndUpdate(
    { _id: id, status: 'borrowed' },
    {
      $set: {
        status: 'available',
        borrowedBy: null,
        borrowedAt: null,
      },
    },
    {
      returnDocument: 'after',
      runValidators: true,
    },
  );
}

function deleteAvailableBook(id) {
  return Book.findOneAndDelete({ _id: id, status: 'available' });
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

module.exports = {
  createBook,
  findBooks,
  findBookById,
  borrowAvailableBook,
  returnBorrowedBook,
  deleteAvailableBook,
  upsertSeedBook,
  seedBooks,
};
