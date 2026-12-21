import {
  Body,
  Controller,
  Middlewares,
  Post,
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
  loginRateLimit,
  refreshRateLimit,
  registerRateLimit,
  resendVerificationRateLimit,
  verifyEmailRateLimit,
} from '../middlewares/rateLimit';
import type { ErrorResponse } from '../dtos/error.dto';
import type { AuthTokens } from '../services/types';

/** The refresh token the browser sent in its cookie, or a 401 without one. */
const refreshTokenOf = (req: ExpressRequest): string => {
  const refreshToken = req.cookies?.refreshToken as string | undefined;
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

  @Post('revoke-expired-tokens')
  @Security('jwt')
  @Response(204, 'No Content')
  @Response<ErrorResponse>(403, 'Only admins can revoke expired tokens')
  public async revokeExpiredTokens(@Request() req: AuthenticatedRequest): Promise<void> {
    await userService.revokeExpiredTokens(req.user!.userId);
  }
}
