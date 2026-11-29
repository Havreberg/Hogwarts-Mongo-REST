const bookRepository = require('../repositories/bookRepository');

function getBooks() {
  return bookRepository.findBooks();
}

function createBook(bookData) {
  return bookRepository.createBook(bookData);
}

module.exports = { getBooks, createBook };
