const express = require('express');
const bookController = require('../controllers/bookController');
const validate = require('../middleware/validate');
const { createBookSchema, borrowBookSchema } = require('../validators/bookValidator');
const { objectIdParamsSchema } = require('../validators/commonValidator');

const router = express.Router();

router.get('/', bookController.getBooks);
router.post('/', validate(createBookSchema, 'body'), bookController.createBook);
router.post(
  '/:id/borrow',
  validate(objectIdParamsSchema, 'params'),
  validate(borrowBookSchema, 'body'),
  bookController.borrowBook,
);
router.post(
  '/:id/return',
  validate(objectIdParamsSchema, 'params'),
  bookController.returnBook,
);
router.delete(
  '/:id',
  validate(objectIdParamsSchema, 'params'),
  bookController.deleteBook,
);

module.exports = router;
