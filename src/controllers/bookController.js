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

async function borrowBook(request, response) {
  const book = await bookService.borrowBook(
    request.validated.params.id,
    request.validated.body.studentName,
  );
  response.status(OK).json(book);
}

async function returnBook(request, response) {
  const book = await bookService.returnBook(request.validated.params.id);
  response.status(OK).json(book);
}

async function deleteBook(request, response) {
  const book = await bookService.deleteBook(request.validated.params.id);
  response.status(OK).json({ message: 'Book deleted.', id: book.id });
}

module.exports = { getBooks, createBook, borrowBook, returnBook, deleteBook };
