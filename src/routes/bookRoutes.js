const express = require('express');
const bookController = require('../controllers/bookController');
const validate = require('../middleware/validate');
const { createBookSchema } = require('../validators/bookValidator');

const router = express.Router();

router.get('/', bookController.getBooks);
router.post('/', validate(createBookSchema, 'body'), bookController.createBook);

module.exports = router;
