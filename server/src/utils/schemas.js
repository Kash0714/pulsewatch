const Joi = require('joi');
const { validateUrlSyntax } = require('./urlValidator');
const { ALLOWED_INTERVALS } = require('../models/Monitor');

const urlRule = Joi.string().trim().max(2000).required().custom((value, helpers) => {
  const result = validateUrlSyntax(value);
  return result.valid ? value : helpers.message(result.reason);
});

const registerSchema = Joi.object({
  email: Joi.string().trim().lowercase().email().max(254).required(),
  password: Joi.string().min(8).max(100).required(),
});

const loginSchema = Joi.object({
  email: Joi.string().trim().lowercase().email().required(),
  password: Joi.string().max(100).required(),
});

const monitorSchema = Joi.object({
  name: Joi.string().trim().min(1).max(60).required(),
  url: urlRule,
  intervalMinutes: Joi.number().valid(...ALLOWED_INTERVALS).default(5),
  expectedStatus: Joi.number().integer().min(100).max(599).default(200),
  timeoutMs: Joi.number().integer().min(1000).max(30000).default(10000),
});

module.exports = { registerSchema, loginSchema, monitorSchema };
