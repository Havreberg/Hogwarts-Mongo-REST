const bookRepository = require('../repositories/bookRepository');
const { NOT_FOUND, CONFLICT } = require('../constants/httpStatus');
const AppError = require('../errors/AppError');

function getBooks() {
  return bookRepository.findBooks();
}

function createBook(bookData) {
  return bookRepository.createBook(bookData);
}

async function borrowBook(id, studentName) {
  const borrowedBook = await bookRepository.borrowAvailableBook(id, studentName);

  if (borrowedBook) {
    return borrowedBook;
  }

  const existingBook = await bookRepository.findBookById(id);

  if (!existingBook) {
    throw new AppError(NOT_FOUND, 'BOOK_NOT_FOUND', 'Book not found.');
  }

  throw new AppError(CONFLICT, 'BOOK_ALREADY_BORROWED', 'Book is already borrowed.');
}

async function returnBook(id) {
  const returnedBook = await bookRepository.returnBorrowedBook(id);

  if (returnedBook) {
    return returnedBook;
  }

  const existingBook = await bookRepository.findBookById(id);

  if (!existingBook) {
    throw new AppError(NOT_FOUND, 'BOOK_NOT_FOUND', 'Book not found.');
  }

  throw new AppError(CONFLICT, 'BOOK_ALREADY_AVAILABLE', 'Book is already available.');
}

async function deleteBook(id) {
  const deletedBook = await bookRepository.deleteAvailableBook(id);

  if (deletedBook) {
    return deletedBook;
  }

  const existingBook = await bookRepository.findBookById(id);

  if (!existingBook) {
    throw new AppError(NOT_FOUND, 'BOOK_NOT_FOUND', 'Book not found.');
  }

  throw new AppError(CONFLICT, 'BOOK_CURRENTLY_BORROWED', 'Book is currently borrowed.');
}

module.exports = { getBooks, createBook, borrowBook, returnBook, deleteBook };
