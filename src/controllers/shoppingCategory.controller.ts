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
import { catalogService } from '../services/catalog.service';
import {
  ShoppingCategory,
  ShoppingCategoryOrderRequest,
  ShoppingCategoryRequest,
  ShoppingCategoryUpdateRequest,
} from '../dtos/catalog.dto';
import type { ErrorResponse } from '../dtos/error.dto';

@Route('shopping-categories')
@Tags('Shopping catalog')
export class ShoppingCategoriesController extends Controller {
  /** Lists every category, in the order MODs gave them. Any signed-in user can do this. */
  @Get('')
  @Security('jwt')
  public async listCategories(): Promise<ShoppingCategory[]> {
    return await catalogService.listCategories();
  }

  /** Adds a category after all the others. Only global MODs and ADMINs can do this. */
  @Post('')
  @Security('jwt')
  @SuccessResponse(201, 'Created')
  @Response<ErrorResponse>(403, 'Only MODs and admins can change the shopping categories')
  @Response<ErrorResponse>(409, 'A category with this name already exists')
  public async createCategory(
    @Request() req: AuthenticatedRequest,
    @Body() body: ShoppingCategoryRequest,
  ): Promise<ShoppingCategory> {
    return await catalogService.createCategory(req.user!.userId, body);
  }

  /**
   * Puts the categories in a new order and returns them in it. `uuids` must name every category
   * once; if one was added or deleted meanwhile, nothing changes (409). Only global MODs and
   * ADMINs can do this.
   */
  @Put('order')
  @Security('jwt')
  @Response<ErrorResponse>(403, 'Only MODs and admins can change the shopping categories')
  @Response<ErrorResponse>(409, 'The categories were changed meanwhile')
  public async reorderCategories(
    @Request() req: AuthenticatedRequest,
    @Body() body: ShoppingCategoryOrderRequest,
  ): Promise<ShoppingCategory[]> {
    return await catalogService.reorderCategories(req.user!.userId, body.uuids);
  }

  /**
   * Changes a category's name or icon; fields left out stay as they are. Only global MODs and
   * ADMINs can do this.
   */
  @Patch('{categoryUuid}')
  @Security('jwt')
  @Response<ErrorResponse>(403, 'Only MODs and admins can change the shopping categories')
  @Response<ErrorResponse>(404, 'Category not found')
  @Response<ErrorResponse>(409, 'A category with this name already exists')
  public async updateCategory(
    @Request() req: AuthenticatedRequest,
    @Path() categoryUuid: string,
    @Body() body: ShoppingCategoryUpdateRequest,
  ): Promise<ShoppingCategory> {
    return await catalogService.updateCategory(req.user!.userId, categoryUuid, body);
  }

  /**
   * Deletes a category. Its products stay, without a category. Only global MODs and ADMINs can
   * do this.
   */
  @Delete('{categoryUuid}')
  @Security('jwt')
  @Response(204, 'No Content')
  @Response<ErrorResponse>(403, 'Only MODs and admins can change the shopping categories')
  @Response<ErrorResponse>(404, 'Category not found')
  public async deleteCategory(
    @Request() req: AuthenticatedRequest,
    @Path() categoryUuid: string,
  ): Promise<void> {
    await catalogService.deleteCategory(req.user!.userId, categoryUuid);
  }
}
