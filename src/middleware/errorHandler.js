const {
  BAD_REQUEST,
  CONFLICT,
  INTERNAL_SERVER_ERROR,
} = require('../constants/httpStatus');
const AppError = require('../errors/AppError');

function invalidJsonError(error) {
  return error instanceof SyntaxError && error.status === BAD_REQUEST && 'body' in error;
}

function toAppError(error) {
  if (error instanceof AppError) {
    return error;
  }

  if (invalidJsonError(error)) {
    return new AppError(BAD_REQUEST, 'INVALID_JSON', 'Request body contains invalid JSON.');
  }

  if (error?.code === 11000) {
    return new AppError(CONFLICT, 'DUPLICATE_KEY', 'A resource with this value already exists.');
  }

  return new AppError(
    INTERNAL_SERVER_ERROR,
    'INTERNAL_SERVER_ERROR',
    'An unexpected error occurred.',
  );
}

function errorHandler(error, _request, response, _next) {
  const appError = toAppError(error);

  if (appError.statusCode === INTERNAL_SERVER_ERROR) {
    console.error(error);
  }

  const payload = {
    error: {
      code: appError.code,
      message: appError.message,
    },
  };

  if (appError.details) {
    payload.error.details = appError.details;
  }

  response.status(appError.statusCode).json(payload);
}

module.exports = errorHandler;
