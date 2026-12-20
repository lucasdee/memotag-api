import {
  Body,
  Controller,
  Delete,
  Get,
  Patch,
  Path,
  Post,
  QueryParam,
  Request,
  Response,
  Route,
  Security,
  SuccessResponse,
  Tags,
} from '@tsoa/runtime';
import { AuthenticatedRequest } from './types';
import { catalogService } from '../services/catalog.service';
import { Product, ProductCreateRequest, ProductUpdateRequest } from '../dtos/catalog.dto';
import type { ErrorResponse } from '../dtos/error.dto';

@Route('products')
@Tags('Shopping catalog')
export class ProductsController extends Controller {
  /**
   * Lists products by name, SYSTEM before CUSTOM for equal names: the SYSTEM products and your
   * own, or only one of them. Nobody else's CUSTOM products are ever listed.
   * @param search Only products whose name contains this, ignoring case and accents.
   * @minLength search 1 Please provide at least 1 character to search for
   * @maxLength search 64 Please provide at most 64 characters to search for
   * @param source `all` (the default), `system` or `mine`.
   * @param limit How many products to return, 20 by default.
   * @isInt limit Please provide a whole number
   * @minimum limit 1 Please provide a limit of at least 1
   * @maximum limit 50 Please provide a limit of at most 50
   * @param offset How many products to skip, for paging.
   * @isInt offset Please provide a whole number
   * @minimum offset 0 Please provide an offset of at least 0
   */
  @Get('')
  @Security('jwt')
  public async searchProducts(
    @Request() req: AuthenticatedRequest,
    @QueryParam() search?: string,
    @QueryParam() source?: 'all' | 'system' | 'mine',
    @QueryParam() limit?: number,
    @QueryParam() offset?: number,
  ): Promise<Product[]> {
    return await catalogService.searchProducts(req.user!.userId, { search, source, limit, offset });
  }

  /**
   * Adds a product: SYSTEM for everyone, which only global MODs and ADMINs can do, or CUSTOM for
   * only you.
   */
  @Post('')
  @Security('jwt')
  @SuccessResponse(201, 'Created')
  @Response<ErrorResponse>(403, 'Only MODs and admins can change the system products')
  @Response<ErrorResponse>(404, 'Category not found')
  @Response<ErrorResponse>(409, 'A product with this name already exists')
  public async createProduct(
    @Request() req: AuthenticatedRequest,
    @Body() body: ProductCreateRequest,
  ): Promise<Product> {
    return await catalogService.createProduct(req.user!.userId, body);
  }

  /**
   * Changes a product's name, category, unit or variants: a SYSTEM product if you are a global MOD
   * or ADMIN, or one of your own. Anyone else's CUSTOM product is answered like one that doesn't
   * exist (404).
   */
  @Patch('{productUuid}')
  @Security('jwt')
  @Response<ErrorResponse>(403, 'Only MODs and admins can change the system products')
  @Response<ErrorResponse>(404, 'Product or category not found')
  @Response<ErrorResponse>(409, 'A product with this name already exists')
  public async updateProduct(
    @Request() req: AuthenticatedRequest,
    @Path() productUuid: string,
    @Body() body: ProductUpdateRequest,
  ): Promise<Product> {
    return await catalogService.updateProduct(req.user!.userId, productUuid, body);
  }

  /** Deletes a product, with the same rights as changing it. */
  @Delete('{productUuid}')
  @Security('jwt')
  @Response(204, 'No Content')
  @Response<ErrorResponse>(403, 'Only MODs and admins can change the system products')
  @Response<ErrorResponse>(404, 'Product not found')
  public async deleteProduct(
    @Request() req: AuthenticatedRequest,
    @Path() productUuid: string,
  ): Promise<void> {
    await catalogService.deleteProduct(req.user!.userId, productUuid);
  }
}
