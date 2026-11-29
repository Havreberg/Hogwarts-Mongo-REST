const { OK, CREATED } = require('../constants/httpStatus');
const bookService = require('../services/bookService');

async function getBooks(_request, response) {
  const books = await bookService.getBooks();
  response.status(OK).json(books);
}

async function createBook(request, response) {
  const book = await bookService.createBook(request.validated.body);
  response.status(CREATED).json(book);
}

module.exports = { getBooks, createBook };
