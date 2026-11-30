const Joi = require('joi');

const objectIdParamsSchema = Joi.object({
  id: Joi.string().pattern(/^[a-fA-F0-9]{24}$/).required(),
});

module.exports = { objectIdParamsSchema };
