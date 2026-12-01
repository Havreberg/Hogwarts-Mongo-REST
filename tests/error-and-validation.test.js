const assert = require('node:assert/strict');
const test = require('node:test');
const express = require('express');
const Joi = require('joi');
const request = require('supertest');

const { CONFLICT } = require('../src/constants/httpStatus');
const AppError = require('../src/errors/AppError');
const errorHandler = require('../src/middleware/errorHandler');
const notFound = require('../src/middleware/notFound');
const validate = require('../src/middleware/validate');
const application = require('../src/app');

function createTestApp(registerRoutes) {
  const app = express();
  app.use(express.json());
  registerRoutes(app);
  app.use(notFound);
  app.use(errorHandler);
  return app;
}

test('unknown routes return the standard 404 response', async () => {
  const response = await request(application).get('/does-not-exist');

  assert.equal(response.status, 404);
  assert.deepEqual(response.body, {
    error: { code: 'NOT_FOUND', message: 'Route not found.' },
  });
});

test('known application errors preserve their status and code', async () => {
  const app = createTestApp((router) => {
    router.get('/conflict', () => {
      throw new AppError(CONFLICT, 'CONFLICT', 'The resource conflicts with existing data.');
    });
  });

  const response = await request(app).get('/conflict');
  assert.equal(response.status, 409);
  assert.equal(response.body.error.code, 'CONFLICT');
});

test('unexpected errors are hidden behind a standard 500 response', async () => {
  const app = createTestApp((router) => {
    router.get('/broken', () => {
      throw new Error('Sensitive implementation detail');
    });
  });

  const originalConsoleError = console.error;
  console.error = () => {};
  let response;

  try {
    response = await request(app).get('/broken');
  } finally {
    console.error = originalConsoleError;
  }

  assert.equal(response.status, 500);
  assert.deepEqual(response.body, {
    error: { code: 'INTERNAL_SERVER_ERROR', message: 'An unexpected error occurred.' },
  });
  assert.equal(JSON.stringify(response.body).includes('Sensitive implementation detail'), false);
});

test('Express 5 forwards rejected async handlers without a wrapper', async () => {
  const app = createTestApp((router) => {
    router.get('/async-failure', async () => {
      throw new AppError(400, 'ASYNC_FAILURE', 'Async route failed.');
    });
  });

  const response = await request(app).get('/async-failure');
  assert.equal(response.status, 400);
  assert.equal(response.body.error.code, 'ASYNC_FAILURE');
});

test('a simulated MongoDB E11000 error becomes a 409 duplicate key response', async () => {
  const app = createTestApp((router) => {
    router.post('/books', (_request, _response, next) => {
      const error = new Error('E11000 duplicate key error');
      error.code = 11000;
      next(error);
    });
  });

  const response = await request(app).post('/books');
  assert.equal(response.status, 409);
  assert.deepEqual(response.body, {
    error: {
      code: 'DUPLICATE_KEY',
      message: 'A resource with this value already exists.',
    },
  });
});

test('invalid JSON receives a standard 400 response', async () => {
  const response = await request(application)
    .post('/health')
    .set('Content-Type', 'application/json')
    .send('{invalid');

  assert.equal(response.status, 400);
  assert.equal(response.body.error.code, 'INVALID_JSON');
});

const createBookSchema = Joi.object({
  title: Joi.string().trim().min(3).required(),
  pages: Joi.number().integer().min(1).required(),
}).required();

function createValidationApp() {
  return createTestApp((router) => {
    router.post('/books', validate(createBookSchema, 'body'), (request_, response) => {
      response.status(201).json(request_.validated.body);
    });
    router.get('/books/:bookId', validate(Joi.object({
      bookId: Joi.number().integer().positive().required(),
    }), 'params'), (request_, response) => {
      response.json(request_.validated.params);
    });
  });
}

test('valid body input is normalized and stored in req.validated.body', async () => {
  const response = await request(createValidationApp())
    .post('/books')
    .send({ title: '  The Hobbit  ', pages: 310 });

  assert.equal(response.status, 201);
  assert.deepEqual(response.body, { title: 'The Hobbit', pages: 310 });
});

test('missing required bodies and unknown fields are rejected before the controller', async () => {
  const app = createValidationApp();
  const missingBody = await request(app).post('/books').set('Content-Type', 'application/json');
  const invalidInput = await request(app).post('/books').send({ pages: 0, unexpected: true });

  assert.equal(missingBody.status, 400);
  assert.equal(missingBody.body.error.code, 'VALIDATION_ERROR');
  assert.equal(invalidInput.status, 400);
  assert.deepEqual(
    invalidInput.body.error.details.map((detail) => detail.field).sort(),
    ['pages', 'title', 'unexpected'],
  );
});

test('route parameters are normalized and stored in req.validated.params', async () => {
  const response = await request(createValidationApp()).get('/books/42');

  assert.equal(response.status, 200);
  assert.deepEqual(response.body, { bookId: 42 });
});
