import type { RequestHandler } from 'express';
import { rateLimit } from 'express-rate-limit';
import { env } from '../config/env';
import type { ErrorResponse } from '../dtos/error.dto';

const MINUTE = 60 * 1000;

/**
 * Limits requests per client IP, counted in memory. That suits a single instance;
 * several instances behind a load balancer would each count separately and need a
 * shared store (e.g. Redis). Behind a proxy, set TRUST_PROXY so that the client IP
 * is taken from X-Forwarded-For rather than being the proxy's own address.
 */
const perIpLimit = (windowMs: number, limit: number): RequestHandler =>
  env.rateLimit.enabled
    ? rateLimit({
        windowMs,
        limit,
        standardHeaders: 'draft-8',
        legacyHeaders: false,
        message: {
          code: 'TOO_MANY_REQUESTS',
          message: 'Too many requests, please try again later',
        } satisfies ErrorResponse,
      })
    : (_req, _res, next) => next();

/** Slows down password guessing; every login also costs a bcrypt comparison. */
export const loginRateLimit = perIpLimit(15 * MINUTE, env.rateLimit.loginMax);

/** Limits account creation; every registration also costs a bcrypt hash. */
export const registerRateLimit = perIpLimit(60 * MINUTE, env.rateLimit.registerMax);

export const refreshRateLimit = perIpLimit(15 * MINUTE, env.rateLimit.refreshMax);

/**
 * Slows down password guessing through account deletion, which also checks the password
 * with bcrypt. Counted separately from login, with the same limit.
 */
export const deleteAccountRateLimit = perIpLimit(15 * MINUTE, env.rateLimit.loginMax);

/**
 * Slows down password guessing through password changes, which also check the current password
 * with bcrypt. Counted separately from login, with the same limit.
 */
export const changePasswordRateLimit = perIpLimit(15 * MINUTE, env.rateLimit.loginMax);

/**
 * Slows down guessing codes that confirm email addresses; every try also checks the password
 * with bcrypt. Counted separately from login, with the same limit.
 */
export const verifyEmailRateLimit = perIpLimit(15 * MINUTE, env.rateLimit.loginMax);

/** Limits new codes like registrations: each one is an email. */
export const resendVerificationRateLimit = perIpLimit(60 * MINUTE, env.rateLimit.registerMax);
