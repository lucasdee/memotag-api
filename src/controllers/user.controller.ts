import {
  Body,
  Controller,
  Delete,
  Get,
  Middlewares,
  Patch,
  Path,
  Put,
  Route,
  Security,
  Tags,
  Request,
  Response,
  QueryParam,
} from '@tsoa/runtime';
import { AuthenticatedRequest } from './types';
import { overviewService } from '../services/overview.service';
import { userService } from '../services/user.service';
import {
  DeleteAccountRequest,
  Overview,
  User,
  UserRoleUpdateRequest,
  UserUpdateRequest,
  UserSummary,
  UserWithRole,
} from '../dtos/user.dto';
import { deleteAccountRateLimit } from '../middlewares/rateLimit';
import { clearRefreshCookie } from '../utils/cookie';
import type { ErrorResponse } from '../dtos/error.dto';

@Route('users')
@Tags('Users')
export class UserController extends Controller {
  /**
   * Lists other users, ordered by username, for example to pick whom to assign a memo to.
   * Only uuid, username and display name are returned. You are never in the list.
   * @param search Only users whose username or display name contains this, ignoring case.
   * @minLength search 1 Please provide at least 1 character to search for
   * @maxLength search 64 Please provide at most 64 characters to search for
   * @param limit How many users to return, 20 by default.
   * @isInt limit Please provide a whole number
   * @minimum limit 1 Please provide a limit of at least 1
   * @maximum limit 50 Please provide a limit of at most 50
   * @param offset How many users to skip, for paging.
   * @isInt offset Please provide a whole number
   * @minimum offset 0 Please provide an offset of at least 0
   */
  @Get('')
  @Security('jwt')
  public async searchUsers(
    @Request() req: AuthenticatedRequest,
    @QueryParam() search?: string,
    @QueryParam() limit?: number,
    @QueryParam() offset?: number,
  ): Promise<UserSummary[]> {
    return await userService.searchUsers(req.user!.userId, { search, limit, offset });
  }

  /**
   * Lists users with their global roles, ordered by username, for managing the roles. Without
   * `search`, only the users whose role is MOD or ADMIN, you included. Only global ADMINs can
   * do this.
   * @param search Any user whose username or display name contains this, ignoring case and accents.
   * @minLength search 1 Please provide at least 1 character to search for
   * @maxLength search 64 Please provide at most 64 characters to search for
   * @param limit How many users to return, 20 by default.
   * @isInt limit Please provide a whole number
   * @minimum limit 1 Please provide a limit of at least 1
   * @maximum limit 50 Please provide a limit of at most 50
   * @param offset How many users to skip, for paging.
   * @isInt offset Please provide a whole number
   * @minimum offset 0 Please provide an offset of at least 0
   */
  @Get('roles')
  @Security('jwt')
  @Response<ErrorResponse>(403, 'Only admins can manage global roles')
  public async listUserRoles(
    @Request() req: AuthenticatedRequest,
    @QueryParam() search?: string,
    @QueryParam() limit?: number,
    @QueryParam() offset?: number,
  ): Promise<UserWithRole[]> {
    return await userService.listUserRoles(req.user!.userId, { search, limit, offset });
  }

  /**
   * Gives a user another global role, and returns the user with it. It takes effect at once,
   * without logging in again. Only global ADMINs can do this, also to themselves, but the last
   * ADMIN can't be given another role.
   */
  @Put('{userUuid}/role')
  @Security('jwt')
  @Response<ErrorResponse>(403, 'Only admins can manage global roles')
  @Response<ErrorResponse>(404, 'User not found')
  @Response<ErrorResponse>(409, "The only admin can't be given another role")
  public async setUserRole(
    @Request() req: AuthenticatedRequest,
    @Path() userUuid: string,
    @Body() body: UserRoleUpdateRequest,
  ): Promise<UserWithRole> {
    return await userService.setUserRole(req.user!.userId, userUuid, body.role);
  }

  @Get('me')
  @Security('jwt')
  @Response<ErrorResponse>(404, 'User not found')
  public async getProfile(@Request() req: AuthenticatedRequest): Promise<User> {
    return userService.getProfile(req.user!.userId);
  }

  /**
   * Returns how many memos and shopping lists are assigned to you, and the 5 of each that were
   * edited last, by anyone, last edited first.
   */
  @Get('me/overview')
  @Security('jwt')
  public async getOverview(@Request() req: AuthenticatedRequest): Promise<Overview> {
    return await overviewService.getOverview(req.user!.userId);
  }

  /**
   * Changes your display name or the currency your new shopping lists are in. A currency the
   * server doesn't know is 422, like one that isn't three capitals.
   */
  @Patch('me')
  @Security('jwt')
  @Response<ErrorResponse>(404, 'User not found')
  public async updateProfile(
    @Request() req: AuthenticatedRequest,
    @Body() body: UserUpdateRequest,
  ): Promise<User> {
    return userService.updateProfile(req.user!.userId, body);
  }

  /**
   * Deletes your account, after checking your password. With it go the memos and shopping lists
   * you wrote (for everyone they are assigned to), the assignments you made to other users'
   * memos and lists, your own assignments to them, your own products, and all your sessions.
   * Tags stay. This can't be undone.
   * Access tokens already issued stay valid until they expire, but no longer find the account.
   */
  @Delete('me')
  @Security('jwt')
  @Middlewares(deleteAccountRateLimit)
  @Response(204, 'No Content')
  @Response<ErrorResponse>(403, 'Incorrect password')
  @Response<ErrorResponse>(404, 'User not found')
  @Response<ErrorResponse>(429, 'Too many requests, please try again later')
  public async deleteAccount(
    @Request() req: AuthenticatedRequest,
    @Body() body: DeleteAccountRequest,
  ): Promise<void> {
    await userService.deleteAccount(req.user!.userId, body.password);
    // The refresh tokens are gone with the account, so the cookie is of no use any more.
    this.setHeader('Set-Cookie', clearRefreshCookie());
  }
}
