import {
  Body,
  Controller,
  Delete,
  Get,
  Patch,
  Path,
  Post,
  Put,
  QueryParam,
  Request,
  Response,
  Route,
  Security,
  SuccessResponse,
  Tags,
} from '@tsoa/runtime';
import { AuthenticatedRequest } from './types';
import { shoppingListService } from '../services/shoppingList.service';
import {
  ShoppingList,
  ShoppingListAssignment,
  ShoppingListCreateRequest,
  ShoppingListCurrencyRequest,
  ShoppingListOnUser,
  ShoppingListOnUserCreateRequest,
  ShoppingListPage,
  ShoppingListUpdateRequest,
} from '../dtos/shoppingList.dto';
import type { TagName } from '../dtos/memo.dto';
import type { ErrorResponse } from '../dtos/error.dto';

const NO_ACCESS = 'Shopping list not found or you do not have access to it';

@Route('shopping-lists')
@Tags('Shopping lists')
export class ShoppingListsController extends Controller {
  /**
   * Lists the shopping lists assigned to you, newest first, one page at a time, optionally
   * filtered by tags and title. For the next page, pass the response's `nextCursor` back as
   * `cursor`, with the same filters.
   * @param tags Only lists with these tags. Repeat the parameter for several: `?tags=a&tags=b`.
   * @maxItems tags 10 Please provide at most 10 tags
   * @param match `all` (the default): lists carrying every given tag. `any`: lists carrying at least one.
   * @param q Only lists whose title, or the name of one of their items, contains this, ignoring case and accents.
   * @minLength q 1 Please provide at least 1 character to search for
   * @maxLength q 128 Please provide at most 128 characters to search for
   * @param limit How many lists to return, 20 by default.
   * @isInt limit Please provide a whole number
   * @minimum limit 1 Please provide a limit of at least 1
   * @maximum limit 50 Please provide a limit of at most 50
   * @param cursor Where the page starts: the previous page's `nextCursor`, unchanged.
   * @maxLength cursor 256 Please provide the nextCursor of a previous page as the cursor
   */
  @Get('')
  @Security('jwt')
  public async listMyLists(
    @Request() req: AuthenticatedRequest,
    @QueryParam() tags?: TagName[],
    @QueryParam() match?: 'all' | 'any',
    @QueryParam() q?: string,
    @QueryParam() limit?: number,
    @QueryParam() cursor?: string,
  ): Promise<ShoppingListPage> {
    return await shoppingListService.listUserLists(req.user!.userId, {
      tags,
      match,
      q,
      limit,
      cursor,
    });
  }

  /** Creates a shopping list; you are its author and its ADMIN. */
  @Post('create')
  @Security('jwt')
  @SuccessResponse(201, 'Created')
  public async createList(
    @Request() req: AuthenticatedRequest,
    @Body() body: ShoppingListCreateRequest,
  ): Promise<ShoppingList> {
    return await shoppingListService.createList(body, req.user!.userId);
  }

  /** Returns your assignment to a shopping list, with the list. */
  @Get('{listUuid}')
  @Security('jwt')
  @Response<ErrorResponse>(403, NO_ACCESS)
  public async getList(
    @Request() req: AuthenticatedRequest,
    @Path() listUuid: string,
  ): Promise<ShoppingListOnUser> {
    return await shoppingListService.getList(listUuid, req.user!.userId);
  }

  /**
   * Lists everyone a shopping list is assigned to, with their role on it and who assigned them,
   * oldest assignment first. Anyone with access to the list can do this.
   */
  @Get('{listUuid}/assignments')
  @Security('jwt')
  @Response<ErrorResponse>(403, NO_ACCESS)
  public async listAssignments(
    @Request() req: AuthenticatedRequest,
    @Path() listUuid: string,
  ): Promise<ShoppingListAssignment[]> {
    return await shoppingListService.listAssignments(listUuid, req.user!.userId);
  }

  /**
   * Removes a user's assignment to a shopping list, with the same rules as for memos: anyone can
   * remove their own (leave the list), and the ones they made if their role is at least as high
   * as the assignee's. ADMINs can remove any, MODs those with the USER role. The author's
   * assignment can't be removed.
   */
  @Delete('{listUuid}/assignments/{userUuid}')
  @Security('jwt')
  @Response(204, 'No Content')
  @Response<ErrorResponse>(
    403,
    'Shopping list not found or you do not have access to it, or you may not remove this assignment',
  )
  @Response<ErrorResponse>(404, 'The user is not assigned to the shopping list')
  public async removeAssignment(
    @Request() req: AuthenticatedRequest,
    @Path() listUuid: string,
    @Path() userUuid: string,
  ): Promise<void> {
    await shoppingListService.removeAssignment(listUuid, userUuid, req.user!.userId);
  }

  /**
   * Changes a shopping list's title, description and tags, and raises its version. Fields left
   * out stay as they are. Only the list's author, ADMINs and MODs can do this. With
   * `expectedVersion`, the changes are only saved while the list still has that version.
   */
  @Patch('{listUuid}')
  @Security('jwt')
  @Response<ErrorResponse>(
    403,
    'Shopping list not found or you do not have access to it, or you are neither its author nor one of its ADMINs or MODs',
  )
  @Response<ErrorResponse>(409, 'This shopping list was changed since you started editing it')
  public async updateList(
    @Request() req: AuthenticatedRequest,
    @Path() listUuid: string,
    @Body() body: ShoppingListUpdateRequest,
  ): Promise<ShoppingList> {
    return await shoppingListService.updateList(listUuid, body, req.user!.userId);
  }

  /**
   * Sets the currency of a shopping list's prices, while none of its items has a price: prices
   * are kept in the currency's minor unit, so they would change their worth. Setting the
   * currency it has always succeeds. Only the list's author, ADMINs and MODs can do this. It
   * doesn't raise the list's version, so it never blocks an edit of the title.
   */
  @Put('{listUuid}/currency')
  @Security('jwt')
  @Response<ErrorResponse>(
    403,
    'Shopping list not found or you do not have access to it, or you are neither its author nor one of its ADMINs or MODs',
  )
  @Response<ErrorResponse>(409, "The currency can't change once items have prices")
  public async setCurrency(
    @Request() req: AuthenticatedRequest,
    @Path() listUuid: string,
    @Body() body: ShoppingListCurrencyRequest,
  ): Promise<ShoppingList> {
    return await shoppingListService.setCurrency(listUuid, body.currency, req.user!.userId);
  }

  /**
   * Deletes a shopping list for everyone it is assigned to, with its assignments and tag links.
   * Only the list's author and ADMINs can do this.
   */
  @Delete('{listUuid}')
  @Security('jwt')
  @Response(204, 'No Content')
  @Response<ErrorResponse>(
    403,
    'Shopping list not found or you do not have access to it, or you are neither its author nor one of its ADMINs',
  )
  public async deleteList(
    @Request() req: AuthenticatedRequest,
    @Path() listUuid: string,
  ): Promise<void> {
    await shoppingListService.deleteList(listUuid, req.user!.userId);
  }

  /**
   * Assigns a shopping list to another user. The list's ADMINs can assign any role, its MODs
   * only USER.
   */
  @Post('assign')
  @Security('jwt')
  @SuccessResponse(201, 'Created')
  @Response<ErrorResponse>(
    403,
    'Shopping list not found or you do not have access to it, or your role on it does not allow this assignment',
  )
  @Response<ErrorResponse>(404, 'User not found')
  @Response<ErrorResponse>(409, 'The user is already assigned to the shopping list')
  public async assignList(
    @Request() req: AuthenticatedRequest,
    @Body() body: ShoppingListOnUserCreateRequest,
  ): Promise<ShoppingListOnUser> {
    return await shoppingListService.assignListToUser(
      body.listUuid,
      body.userUuid,
      req.user!.userId,
      body.role,
    );
  }
}
