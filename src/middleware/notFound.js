const { NOT_FOUND } = require('../constants/httpStatus');
const AppError = require('../errors/AppError');

function notFound(_request, _response, next) {
  next(new AppError(NOT_FOUND, 'NOT_FOUND', 'Route not found.'));
}

module.exports = notFound;
