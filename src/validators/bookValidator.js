const Joi = require('joi');

const createBookSchema = Joi.object({
  title: Joi.string().trim().min(1).required(),
  author: Joi.string().trim().min(1).required(),
  status: Joi.any().forbidden(),
  borrowedBy: Joi.any().forbidden(),
  borrowedAt: Joi.any().forbidden(),
});

module.exports = { createBookSchema };
