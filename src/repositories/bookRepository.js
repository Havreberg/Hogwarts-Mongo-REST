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

async function upsertSeedBook(bookData) {
  const filter = { title: bookData.title, author: bookData.author };

  try {
    return await Book.findOneAndUpdate(
      filter,
      { $setOnInsert: bookData },
      {
        returnDocument: 'after',
        upsert: true,
        runValidators: true,
        setDefaultsOnInsert: true,
      },
    );
  } catch (error) {
    if (error?.code !== 11000) {
      throw error;
    }

    return Book.findOne(filter);
  }
}

async function seedBooks(books) {
  await Book.init();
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
