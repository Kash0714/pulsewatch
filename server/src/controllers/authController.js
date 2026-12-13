const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const AppError = require('../utils/AppError');

function signToken(user) {
  return jwt.sign({ sub: user._id.toString() }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  });
}

const publicUser = (u) => ({ id: u._id, email: u.email });

async function register(req, res, next) {
  try {
    const { email, password } = req.body;
    if (await User.findOne({ email })) throw new AppError('An account with this email already exists', 409);
    const user = await User.create({ email, passwordHash: await bcrypt.hash(password, 10) });
    res.status(201).json({ token: signToken(user), user: publicUser(user) });
  } catch (err) {
    next(err);
  }
}

async function login(req, res, next) {
  try {
    const { email, password } = req.body;
    const user = await User.findOne({ email: email.toLowerCase() });
    // Same message for unknown email and wrong password, so accounts can't be probed
    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      throw new AppError('Incorrect email or password', 401);
    }
    res.json({ token: signToken(user), user: publicUser(user) });
  } catch (err) {
    next(err);
  }
}

module.exports = { register, login };
