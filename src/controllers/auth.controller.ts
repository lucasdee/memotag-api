import {
  Body,
  Controller,
  Middlewares,
  Post,
  Put,
  Route,
  Tags,
  Security,
  Response,
  Request,
  SuccessResponse,
} from '@tsoa/runtime';
import type { Request as ExpressRequest } from 'express';
import { buildRefreshCookie, clearRefreshCookie } from '../utils/cookie';
import { userService } from '../services/user.service';
import {
  ChangePasswordRequest,
  LoginRequest,
  RegisterRequest,
  AuthResponse,
  VerifyEmailRequest,
  ResendVerificationRequest,
} from '../dtos/auth.dto';
import { User } from '../dtos/user.dto';
import { AuthenticatedRequest } from './types';
import { AuthError } from '../errors';
import {
  changePasswordRateLimit,
  loginRateLimit,
  refreshRateLimit,
  registerRateLimit,
  resendVerificationRateLimit,
  verifyEmailRateLimit,
} from '../middlewares/rateLimit';
import type { ErrorResponse } from '../dtos/error.dto';
import type { AuthTokens } from '../services/types';

/**
 * The refresh token cookie the browser sent, if any. cookie-parser turns a value that starts with
 * "j:" into an object, which isn't a token: anything but a string counts as no cookie.
 */
const refreshCookieOf = (req: ExpressRequest): string | undefined => {
  const value: unknown = req.cookies?.refreshToken;
  return typeof value === 'string' ? value : undefined;
};

/** The refresh token the browser sent in its cookie, or a 401 without one. */
const refreshTokenOf = (req: ExpressRequest): string => {
  const refreshToken = refreshCookieOf(req);
  if (!refreshToken) throw new AuthError('REFRESH_TOKEN_MISSING', 'No refresh token in cookie');
  return refreshToken;
};

@Route('auth')
@Tags('Auth')
export class AuthController extends Controller {
  /** Puts the refresh token in its cookie and returns the rest; the body never carries it. */
  private respondWith(tokens: AuthTokens): AuthResponse {
    this.setHeader(
      'Set-Cookie',
      buildRefreshCookie(tokens.refreshToken, tokens.refreshTokenExpiresOn),
    );
    return {
      accessToken: tokens.accessToken,
      accessTokenExpiresOn: tokens.accessTokenExpiresOn,
      refreshTokenExpiresOn: tokens.refreshTokenExpiresOn,
    };
  }

  @Post('register')
  @SuccessResponse(201, 'Created')
  @Middlewares(registerRateLimit)
  @Response<ErrorResponse>(403, 'Registration is turned off')
  @Response<ErrorResponse>(409, 'Username is already taken')
  @Response<ErrorResponse>(429, 'Too many requests, please try again later')
  @Response<ErrorResponse>(503, 'The email with the code could not be sent')
  public async register(@Body() body: RegisterRequest): Promise<User> {
    return userService.register(body);
  }

  @Post('login')
  @Middlewares(loginRateLimit)
  @Response<ErrorResponse>(401, 'Invalid credentials')
  @Response<ErrorResponse>(403, 'The email address is not confirmed yet')
  @Response<ErrorResponse>(429, 'Too many requests, please try again later')
  public async login(@Body() body: LoginRequest): Promise<AuthResponse> {
    return this.respondWith(await userService.login(body));
  }

  /**
   * Confirms the email address of a new account with the code emailed to it, and logs in like
   * `POST /auth/login`. An account that is already confirmed is just logged in.
   */
  @Post('verify-email')
  @Middlewares(verifyEmailRateLimit)
  @Response<ErrorResponse>(401, 'Invalid credentials')
  @Response<ErrorResponse>(403, 'The code is incorrect, or no longer valid')
  @Response<ErrorResponse>(429, 'Too many requests, please try again later')
  public async verifyEmail(@Body() body: VerifyEmailRequest): Promise<AuthResponse> {
    return this.respondWith(await userService.verifyEmail(body));
  }

  /**
   * Emails a new code to an account whose address isn't confirmed yet. Does nothing if it is, or
   * if the last code went out less than a minute ago.
   */
  @Post('verify-email/resend')
  @Middlewares(resendVerificationRateLimit)
  @Response(204, 'No Content')
  @Response<ErrorResponse>(401, 'Invalid credentials')
  @Response<ErrorResponse>(429, 'Too many requests, please try again later')
  @Response<ErrorResponse>(503, 'The email with the code could not be sent')
  public async resendVerificationCode(@Body() body: ResendVerificationRequest): Promise<void> {
    await userService.resendVerificationCode(body);
  }

  @Post('refresh')
  @Middlewares(refreshRateLimit)
  @Response<ErrorResponse>(429, 'Too many requests, please try again later')
  public async refresh(@Request() req: ExpressRequest): Promise<AuthResponse> {
    return this.respondWith(await userService.refreshAccessToken(refreshTokenOf(req)));
  }

  /**
   * Ends the session identified by the refresh token cookie. No access token is
   * needed, so a client whose access token has expired can still log out.
   */
  @Post('logout')
  @Response(204, 'No Content')
  @Response<ErrorResponse>(401, 'Missing, invalid or expired refresh token')
  public async logout(@Request() req: ExpressRequest): Promise<void> {
    // Set on the response directly, not via this.setHeader, so that the cookie is
    // also cleared when logout fails: a rejected cookie is of no use to the client.
    req.res?.setHeader('Set-Cookie', clearRefreshCookie());
    await userService.logout(refreshTokenOf(req));
  }

  /**
   * Changes your password, after checking the current one. The new one follows the same rules as
   * at registration. Unless `signOutOtherDevices` is false, every other device is signed out:
   * the login whose refresh token cookie comes with the request stays, and without the cookie
   * every login ends. Access tokens already issued stay valid until they expire.
   */
  @Put('password')
  @Security('jwt')
  @Middlewares(changePasswordRateLimit)
  @Response(204, 'No Content')
  @Response<ErrorResponse>(403, 'Incorrect password')
  @Response<ErrorResponse>(404, 'User not found')
  @Response<ErrorResponse>(422, 'The new password is invalid, too common, or found in a breach')
  @Response<ErrorResponse>(429, 'Too many requests, please try again later')
  public async changePassword(
    @Request() req: AuthenticatedRequest,
    @Body() body: ChangePasswordRequest,
  ): Promise<void> {
    // The cookie reaches this endpoint because it is under /auth, the cookie's path; it tells
    // which login is the caller's own, to keep.
    await userService.changePassword(req.user!.userId, body, refreshCookieOf(req));
  }

  @Post('revoke-expired-tokens')
  @Security('jwt')
  @Response(204, 'No Content')
  @Response<ErrorResponse>(403, 'Only admins can revoke expired tokens')
  public async revokeExpiredTokens(@Request() req: AuthenticatedRequest): Promise<void> {
    await userService.revokeExpiredTokens(req.user!.userId);
  }
}
