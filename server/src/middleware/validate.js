const AppError = require('../utils/AppError');

/** Validates req.body against a Joi schema and replaces it with the cleaned value. */
function validate(schema) {
  return (req, res, next) => {
    const { value, error } = schema.validate(req.body, { abortEarly: false, stripUnknown: true });
    if (error) {
      const errors = error.details.map((d) => ({ field: d.path.join('.'), message: d.message.replace(/"/g, '') }));
      return next(new AppError('Validation failed', 400, errors));
    }
    req.body = value;
    next();
  };
}

module.exports = validate;
