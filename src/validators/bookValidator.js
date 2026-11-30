const Joi = require('joi');

const createBookSchema = Joi.object({
  title: Joi.string().trim().min(1).required(),
  author: Joi.string().trim().min(1).required(),
  status: Joi.any().forbidden(),
  borrowedBy: Joi.any().forbidden(),
  borrowedAt: Joi.any().forbidden(),
});

const borrowBookSchema = Joi.object({
  studentName: Joi.string().trim().min(1).required(),
}).required();

module.exports = { createBookSchema, borrowBookSchema };
