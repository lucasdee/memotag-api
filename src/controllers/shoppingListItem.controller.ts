import {
  Body,
  Controller,
  Delete,
  Get,
  Patch,
  Path,
  Post,
  Put,
  Request,
  Response,
  Route,
  Security,
  SuccessResponse,
  Tags,
} from '@tsoa/runtime';
import { AuthenticatedRequest } from './types';
import { shoppingListItemService } from '../services/shoppingListItem.service';
import {
  ShoppingListItem,
  ShoppingListItemCheckRequest,
  ShoppingListItemCreateRequest,
  ShoppingListItemUpdateRequest,
} from '../dtos/shoppingList.dto';
import type { ErrorResponse } from '../dtos/error.dto';

const NO_ACCESS = 'Shopping list not found or you do not have access to it';
const NOT_EDITOR =
  'Shopping list not found or you do not have access to it, or you are neither its author nor one of its ADMINs or MODs';

@Route('shopping-lists')
@Tags('Shopping lists')
export class ShoppingListItemsController extends Controller {
  /** Lists a shopping list's items, oldest first. Anyone with access to the list can do this. */
  @Get('{listUuid}/items')
  @Security('jwt')
  @Response<ErrorResponse>(403, NO_ACCESS)
  public async listItems(
    @Request() req: AuthenticatedRequest,
    @Path() listUuid: string,
  ): Promise<ShoppingListItem[]> {
    return await shoppingListItemService.listItems(listUuid, req.user!.userId);
  }

  /**
   * Adds an item to a shopping list: typed in, or picked from a product (`productUuid`, with the
   * product's name, category and unit sent too). Only the list's author, ADMINs and MODs can do
   * this, and a list has at most 200 items.
   */
  @Post('{listUuid}/items')
  @Security('jwt')
  @SuccessResponse(201, 'Created')
  @Response<ErrorResponse>(403, NOT_EDITOR)
  @Response<ErrorResponse>(404, 'Category or product not found')
  @Response<ErrorResponse>(409, 'A shopping list can have at most 200 items')
  public async addItem(
    @Request() req: AuthenticatedRequest,
    @Path() listUuid: string,
    @Body() body: ShoppingListItemCreateRequest,
  ): Promise<ShoppingListItem> {
    return await shoppingListItemService.addItem(listUuid, body, req.user!.userId);
  }

  /**
   * Changes an item's name, description, quantity, unit, unit price or category; null removes an
   * optional one. Only the list's author, ADMINs and MODs can do this. The last change wins.
   */
  @Patch('{listUuid}/items/{itemUuid}')
  @Security('jwt')
  @Response<ErrorResponse>(403, NOT_EDITOR)
  @Response<ErrorResponse>(404, 'The shopping list has no such item, or the category is not found')
  public async updateItem(
    @Request() req: AuthenticatedRequest,
    @Path() listUuid: string,
    @Path() itemUuid: string,
    @Body() body: ShoppingListItemUpdateRequest,
  ): Promise<ShoppingListItem> {
    return await shoppingListItemService.updateItem(listUuid, itemUuid, body, req.user!.userId);
  }

  /**
   * Checks or unchecks an item, which anyone with access to the list can do. It sets the state
   * sent, so checking an item twice changes nothing and keeps who checked it first.
   */
  @Put('{listUuid}/items/{itemUuid}/checked')
  @Security('jwt')
  @Response<ErrorResponse>(403, NO_ACCESS)
  @Response<ErrorResponse>(404, 'The shopping list has no such item')
  public async setChecked(
    @Request() req: AuthenticatedRequest,
    @Path() listUuid: string,
    @Path() itemUuid: string,
    @Body() body: ShoppingListItemCheckRequest,
  ): Promise<ShoppingListItem> {
    return await shoppingListItemService.setChecked(
      listUuid,
      itemUuid,
      body.checked,
      req.user!.userId,
    );
  }

  /** Deletes an item. Only the list's author, ADMINs and MODs can do this. */
  @Delete('{listUuid}/items/{itemUuid}')
  @Security('jwt')
  @Response(204, 'No Content')
  @Response<ErrorResponse>(403, NOT_EDITOR)
  @Response<ErrorResponse>(404, 'The shopping list has no such item')
  public async deleteItem(
    @Request() req: AuthenticatedRequest,
    @Path() listUuid: string,
    @Path() itemUuid: string,
  ): Promise<void> {
    await shoppingListItemService.deleteItem(listUuid, itemUuid, req.user!.userId);
  }
}
