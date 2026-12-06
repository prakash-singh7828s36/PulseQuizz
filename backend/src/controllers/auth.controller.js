import User from '../models/User.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { clearAuthCookie, setAuthCookie, signAuthToken } from '../utils/token.js';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PUBLIC_REGISTRATION_ROLES = ['organizer', 'participant'];

function formatUserResponse(user) {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role,
    profileImage: user.profileImage || '',
    isActive: user.isActive,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

export const register = asyncHandler(async (req, res, next) => {
  const { name, email, password, role } = req.body || {};

  if (
    typeof name !== 'string' ||
    typeof email !== 'string' ||
    typeof password !== 'string' ||
    (role !== undefined && typeof role !== 'string')
  ) {
    const error = new Error('Invalid input payload.');
    error.statusCode = 400;
    return next(error);
  }

  const trimmedName = name.trim();
  const normalizedEmail = email.trim().toLowerCase();
  const requestedRole = role ? role.trim().toLowerCase() : 'participant';

  if (trimmedName.length < 2 || trimmedName.length > 80) {
    const error = new Error('Full name must be between 2 and 80 characters.');
    error.statusCode = 400;
    return next(error);
  }

  if (!EMAIL_REGEX.test(normalizedEmail)) {
    const error = new Error('Please provide a valid email address.');
    error.statusCode = 400;
    return next(error);
  }

  if (password.length < 8 || password.length > 128) {
    const error = new Error('Password must be between 8 and 128 characters.');
    error.statusCode = 400;
    return next(error);
  }

  if (requestedRole === 'admin') {
    const error = new Error('Admin accounts cannot be created via public registration.');
    error.statusCode = 403;
    return next(error);
  }

  if (!PUBLIC_REGISTRATION_ROLES.includes(requestedRole)) {
    const error = new Error('Role must be either organizer or participant.');
    error.statusCode = 400;
    return next(error);
  }

  const existingUser = await User.findOne({ email: normalizedEmail });
  if (existingUser) {
    const error = new Error('An account with this email already exists.');
    error.statusCode = 409;
    return next(error);
  }

  const user = await User.create({
    name: trimmedName,
    email: normalizedEmail,
    password,
    role: requestedRole,
  });

  const token = signAuthToken(user);
  setAuthCookie(res, req, token);

  res.status(201).json({
    success: true,
    message: 'Account created successfully.',
    user: formatUserResponse(user),
  });
});

export const login = asyncHandler(async (req, res, next) => {
  const { email, password } = req.body || {};

  if (typeof email !== 'string' || typeof password !== 'string') {
    const error = new Error('Email and password must be valid text values.');
    error.statusCode = 400;
    return next(error);
  }

  const normalizedEmail = email.trim().toLowerCase();
  if (!EMAIL_REGEX.test(normalizedEmail) || !password) {
    const error = new Error('Please provide a valid email and password.');
    error.statusCode = 400;
    return next(error);
  }

  const user = await User.findOne({ email: normalizedEmail }).select('+password');
  if (!user) {
    const error = new Error('Invalid email or password.');
    error.statusCode = 401;
    return next(error);
  }

  if (!user.isActive) {
    const error = new Error('This account has been deactivated.');
    error.statusCode = 403;
    return next(error);
  }

  const isPasswordValid = await user.comparePassword(password);
  if (!isPasswordValid) {
    const error = new Error('Invalid email or password.');
    error.statusCode = 401;
    return next(error);
  }

  const token = signAuthToken(user);
  setAuthCookie(res, req, token);

  res.status(200).json({
    success: true,
    message: 'Signed in successfully.',
    user: formatUserResponse(user),
  });
});

export const getMe = asyncHandler(async (req, res) => {
  res.status(200).json({
    success: true,
    user: formatUserResponse(req.user),
  });
});

export const logout = asyncHandler(async (req, res) => {
  clearAuthCookie(res, req);
  res.status(200).json({
    success: true,
    message: 'Signed out successfully.',
  });
});
