import { memoService } from './memo.service';
import { shoppingListService } from './shoppingList.service';
import { Overview } from '../dtos/user.dto';

/** How many memos and lists an overview shows of each. */
const OVERVIEW_LENGTH = 5;

class OverviewService {
  /** The user's memos and shopping lists at a glance: how many of each, and the latest. */
  async getOverview(userId: number): Promise<Overview> {
    const [memos, lists] = await Promise.all([
      memoService.getUserOverview(userId, OVERVIEW_LENGTH),
      shoppingListService.getUserOverview(userId, OVERVIEW_LENGTH),
    ]);
    return { ...memos, ...lists };
  }
}

export const overviewService = new OverviewService();
