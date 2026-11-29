const { BAD_REQUEST } = require('../constants/httpStatus');
const AppError = require('../errors/AppError');

const supportedSources = new Set(['body', 'params']);

function formatDetails(details) {
  return details.map((detail) => ({
    field: detail.path.join('.') || 'request',
    message: detail.message,
  }));
}

function validate(schema, source) {
  if (!supportedSources.has(source)) {
    throw new TypeError("Validation source must be either 'body' or 'params'.");
  }

  return (request, _response, next) => {
    const { error, value } = schema.validate(request[source], {
      abortEarly: false,
      allowUnknown: false,
      convert: true,
    });

    if (error) {
      return next(new AppError(
        BAD_REQUEST,
        'VALIDATION_ERROR',
        'Request validation failed.',
        formatDetails(error.details),
      ));
    }

    request.validated ??= {};
    request.validated[source] = value;
    return next();
  };
}

module.exports = validate;
