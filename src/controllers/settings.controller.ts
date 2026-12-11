import {
  Body,
  Controller,
  Get,
  Patch,
  Request,
  Response,
  Route,
  Security,
  Tags,
} from '@tsoa/runtime';
import { AuthenticatedRequest } from './types';
import { settingsService } from '../services/settings.service';
import { SystemSettings, SystemSettingsUpdateRequest } from '../dtos/settings.dto';
import type { ErrorResponse } from '../dtos/error.dto';

@Route('settings')
@Tags('Settings')
export class SettingsController extends Controller {
  /**
   * Returns the system settings. Needs no access token, so that clients can tell before
   * anyone logs in whether registration is open.
   */
  @Get('')
  public async getSettings(): Promise<SystemSettings> {
    return await settingsService.getSettings();
  }

  /**
   * Changes the system settings and returns them all. Settings left out stay as they are.
   * Only users whose global role is ADMIN can do this.
   */
  @Patch('')
  @Security('jwt')
  @Response<ErrorResponse>(403, 'Only admins can change the system settings')
  public async updateSettings(
    @Request() req: AuthenticatedRequest,
    @Body() body: SystemSettingsUpdateRequest,
  ): Promise<SystemSettings> {
    return await settingsService.updateSettings(req.user!.userId, body);
  }
}
