import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ValidateError } from '@tsoa/runtime';
import { MEMO_LIST_DEFAULT_LIMIT, memoService, normalizeTags } from '../../services/memo.service';
import { memoRepository, type PublicMemo } from '../../repositories/memo.repository';
import { userRepository } from '../../repositories/user.repository';
import { ConflictError, ForbiddenError, NotFoundError } from '../../errors';
import { prismaError } from '../helpers/errors';
import { decodeMemoCursor, encodeMemoCursor } from '../../utils/memoCursor';

vi.mock('../../repositories/memo.repository', () => ({
  memoRepository: {
    listUserMemos: vi.fn(),
    listUserTags: vi.fn(),
    createMemo: vi.fn(),
    updateMemo: vi.fn(),
    deleteMemo: vi.fn(),
    findMemoAccess: vi.fn(),
    findUserMemo: vi.fn(),
    listMemoAssignments: vi.fn(),
    findAssignment: vi.fn(),
    removeAssignment: vi.fn(),
    assignMemoToUser: vi.fn(),
  },
}));

vi.mock('../../repositories/user.repository', () => ({
  userRepository: { findIdByUuid: vi.fn() },
}));

const memos = vi.mocked(memoRepository);
const users = vi.mocked(userRepository);

const createdAt = new Date('2026-01-01T00:00:00.000Z');
const updatedAt = new Date('2026-01-03T00:00:00.000Z');
const assignedAt = new Date('2026-01-02T00:00:00.000Z');

/** A memo as the repository returns it (Prisma's nested select shape). */
const publicMemo = {
  uuid: 'memo-uuid',
  title: 'Title',
  content: 'Content',
  createdAt,
  updatedAt,
  version: 2,
  author: { uuid: 'alice-uuid', username: 'alice', displayName: 'Alice' },
  updatedBy: { uuid: 'bob-uuid', username: 'bob', displayName: null } as PublicMemo['updatedBy'],
  tags: [] as { tag: { name: string } }[],
};

/** The memo as the API returns it. */
const memoDto = {
  uuid: 'memo-uuid',
  title: 'Title',
  content: 'Content',
  authorUuid: 'alice-uuid',
  authorUsername: 'alice',
  authorDisplayName: 'Alice',
  createdAt,
  updatedAt,
  updatedByUuid: 'bob-uuid' as string | null,
  updatedByUsername: 'bob' as string | null,
  updatedByDisplayName: null as string | null,
  version: 2,
  tags: [] as string[],
};

const withTags = (...names: string[]) => ({
  ...publicMemo,
  tags: names.map((name) => ({ tag: { name } })),
});

const publicLink = {
  role: 'USER' as const,
  assignedAt,
  memo: { uuid: 'memo-uuid' },
  user: { uuid: 'bob-uuid' },
  assignedBy: { uuid: 'alice-uuid' },
};

const linkDto = {
  memoUuid: 'memo-uuid',
  userUuid: 'bob-uuid',
  assignedByUuid: 'alice-uuid',
  assignedAt,
  role: 'USER',
};

/** Access to memo 10, written by user 99, for caller 1 with the given role on it. */
const accessWithCallerRole = (role: 'USER' | 'MOD' | 'ADMIN' | null) => ({
  id: 10,
  authorId: 99,
  users: role ? [{ role }] : [],
});

/** Access to memo 10 for caller 1 as its author, with the given role on it. */
const authorAccess = (role: 'USER' | 'MOD' | 'ADMIN' | null) => ({
  ...accessWithCallerRole(role),
  authorId: 1,
});

beforeEach(() => {
  vi.resetAllMocks();
});

describe('MemoService.listUserMemos', () => {
  /** `count` links to memos created a minute apart, newest first, as the repository orders them. */
  const links = (count: number) =>
    Array.from({ length: count }, (_, i) => ({
      ...publicLink,
      memo: {
        ...publicMemo,
        uuid: `00000000-0000-4000-8000-00000000000${i}`,
        createdAt: new Date(createdAt.getTime() - i * 60_000),
      },
    }));

  it('returns the user’s memos with related records flattened to uuids', async () => {
    memos.listUserMemos.mockResolvedValue([{ ...publicLink, memo: publicMemo }]);

    expect(await memoService.listUserMemos(1)).toEqual({
      items: [{ ...linkDto, memo: memoDto }],
      nextCursor: null,
    });
    expect(memos.listUserMemos).toHaveBeenCalledWith(
      1,
      { tags: [], match: 'all' },
      { take: MEMO_LIST_DEFAULT_LIMIT + 1, after: undefined },
    );
  });

  it('normalizes the tag filter and passes the match mode through', async () => {
    memos.listUserMemos.mockResolvedValue([]);

    await memoService.listUserMemos(1, { tags: ['Home', ' home', 'WORK'], match: 'any' });

    expect(memos.listUserMemos).toHaveBeenCalledWith(
      1,
      { tags: ['home', 'work'], match: 'any' },
      expect.anything(),
    );
  });

  it('passes the title search through as sent', async () => {
    memos.listUserMemos.mockResolvedValue([]);

    await memoService.listUserMemos(1, { q: ' Report ' });

    expect(memos.listUserMemos).toHaveBeenCalledWith(
      1,
      { tags: [], match: 'all', q: ' Report ' },
      expect.anything(),
    );
  });

  it('asks for one more than the limit, and returns a cursor after the last memo kept', async () => {
    memos.listUserMemos.mockResolvedValue(links(3));

    const page = await memoService.listUserMemos(1, { limit: 2 });

    expect(memos.listUserMemos).toHaveBeenCalledWith(1, expect.anything(), {
      take: 3,
      after: undefined,
    });
    const [first, second] = links(2);
    expect(page.items.map((item) => item.memo?.uuid)).toEqual([first.memo.uuid, second.memo.uuid]);
    expect(decodeMemoCursor(page.nextCursor!)).toEqual({
      createdAt: second.memo.createdAt,
      uuid: second.memo.uuid,
    });
  });

  it('returns no cursor when nothing follows the page', async () => {
    memos.listUserMemos.mockResolvedValue(links(2));

    expect((await memoService.listUserMemos(1, { limit: 2 })).nextCursor).toBeNull();
  });

  it('starts after the position in the cursor', async () => {
    memos.listUserMemos.mockResolvedValue([]);
    const after = { createdAt, uuid: '123e4567-e89b-12d3-a456-426614174000' };

    await memoService.listUserMemos(1, { cursor: encodeMemoCursor(after) });

    expect(memos.listUserMemos).toHaveBeenCalledWith(1, expect.anything(), {
      take: MEMO_LIST_DEFAULT_LIMIT + 1,
      after,
    });
  });

  it('rejects a malformed cursor before querying', async () => {
    await expect(memoService.listUserMemos(1, { cursor: 'nonsense' })).rejects.toBeInstanceOf(
      ValidateError,
    );
    expect(memos.listUserMemos).not.toHaveBeenCalled();
  });

  it('returns each memo’s tags as sorted names', async () => {
    memos.listUserMemos.mockResolvedValue([{ ...publicLink, memo: withTags('work', 'home') }]);

    const {
      items: [link],
    } = await memoService.listUserMemos(1);

    expect(link.memo?.tags).toEqual(['home', 'work']);
  });
});

describe('normalizeTags', () => {
  it('trims, lowercases and de-duplicates, keeping the first occurrence order', () => {
    expect(normalizeTags([' Work', 'home', 'WORK', 'Home '])).toEqual(['work', 'home']);
  });

  it('treats missing tags as none', () => {
    expect(normalizeTags()).toEqual([]);
  });
});

describe('MemoService.listUserTags', () => {
  it('flattens the counts and sorts the tags by name', async () => {
    memos.listUserTags.mockResolvedValue([
      { name: 'work', _count: { memos: 1 } },
      { name: 'home', _count: { memos: 2 } },
    ]);

    expect(await memoService.listUserTags(1)).toEqual([
      { name: 'home', memoCount: 2 },
      { name: 'work', memoCount: 1 },
    ]);
    expect(memos.listUserTags).toHaveBeenCalledWith(1);
  });
});

describe('MemoService.createMemo', () => {
  it('creates the memo for its author and returns it with the author’s uuid, edited by no one', async () => {
    memos.createMemo.mockResolvedValue({ ...publicMemo, updatedBy: null });

    expect(await memoService.createMemo('Title', 'Content', 1)).toEqual({
      ...memoDto,
      updatedByUuid: null,
      updatedByUsername: null,
      updatedByDisplayName: null,
    });
    expect(memos.createMemo).toHaveBeenCalledWith('Title', 'Content', 1, []);
  });

  it('normalizes the tags before creating the memo', async () => {
    memos.createMemo.mockResolvedValue(withTags('home'));

    expect(await memoService.createMemo('Title', 'Content', 1, ['Home', 'home'])).toEqual({
      ...memoDto,
      tags: ['home'],
    });
    expect(memos.createMemo).toHaveBeenCalledWith('Title', 'Content', 1, ['home']);
  });
});

describe('MemoService.getMemo', () => {
  it('returns the caller’s assignment with the memo', async () => {
    memos.findUserMemo.mockResolvedValue({ ...publicLink, memo: publicMemo });

    expect(await memoService.getMemo('memo-uuid', 1)).toEqual({ ...linkDto, memo: memoDto });
    expect(memos.findUserMemo).toHaveBeenCalledWith('memo-uuid', 1);
  });

  it('answers a memo the caller is not assigned to as if it did not exist', async () => {
    memos.findUserMemo.mockResolvedValue(null);

    await expect(memoService.getMemo('memo-uuid', 1)).rejects.toThrow(
      new ForbiddenError('MEMO_NO_ACCESS', 'Memo not found or you do not have access to it'),
    );
  });
});

describe('MemoService.updateMemo', () => {
  it.each(['MOD', 'ADMIN'] as const)(
    'lets a %s change the title, content and normalized tags',
    async (role) => {
      memos.findMemoAccess.mockResolvedValue(accessWithCallerRole(role));
      memos.updateMemo.mockResolvedValue(withTags('home'));

      const changes = { title: 'New', content: 'Changed', tags: ['HOME', 'home'] };
      expect(await memoService.updateMemo('memo-uuid', changes, 1)).toEqual({
        ...memoDto,
        tags: ['home'],
      });
      expect(memos.findMemoAccess).toHaveBeenCalledWith('memo-uuid', 1);
      expect(memos.updateMemo).toHaveBeenCalledWith(
        10,
        { title: 'New', content: 'Changed', tagNames: ['home'] },
        1,
        undefined,
      );
    },
  );

  it.each(['USER', null] as const)(
    'lets the author edit, even with role %s on the memo',
    async (role) => {
      memos.findMemoAccess.mockResolvedValue(authorAccess(role));
      memos.updateMemo.mockResolvedValue(publicMemo);

      expect(await memoService.updateMemo('memo-uuid', { title: 'New' }, 1)).toEqual(memoDto);
    },
  );

  it('keeps the tags when none are given', async () => {
    memos.findMemoAccess.mockResolvedValue(accessWithCallerRole('ADMIN'));
    memos.updateMemo.mockResolvedValue(publicMemo);

    await memoService.updateMemo('memo-uuid', { content: 'Changed' }, 1);

    expect(memos.updateMemo).toHaveBeenCalledWith(
      10,
      { title: undefined, content: 'Changed', tagNames: undefined },
      1,
      undefined,
    );
  });

  it('removes all tags when given an empty list', async () => {
    memos.findMemoAccess.mockResolvedValue(accessWithCallerRole('ADMIN'));
    memos.updateMemo.mockResolvedValue(publicMemo);

    await memoService.updateMemo('memo-uuid', { tags: [] }, 1);

    expect(memos.updateMemo).toHaveBeenCalledWith(
      10,
      expect.objectContaining({ tagNames: [] }),
      1,
      undefined,
    );
  });

  it.each([
    ['does not exist', null],
    ['is not shared with the caller', accessWithCallerRole(null)],
  ])('forbids editing a memo that %s, without telling which', async (_l, access) => {
    memos.findMemoAccess.mockResolvedValue(access);

    await expect(memoService.updateMemo('memo-uuid', { title: 'New' }, 1)).rejects.toThrow(
      new ForbiddenError('MEMO_NO_ACCESS', 'Memo not found or you do not have access to it'),
    );
    expect(memos.updateMemo).not.toHaveBeenCalled();
  });

  it('forbids a caller with the USER role who is not the author', async () => {
    memos.findMemoAccess.mockResolvedValue(accessWithCallerRole('USER'));

    await expect(memoService.updateMemo('memo-uuid', { title: 'New' }, 1)).rejects.toThrow(
      new ForbiddenError(
        'MEMO_EDIT_FORBIDDEN',
        "Only the memo's author, ADMINs and MODs can edit it",
      ),
    );
    expect(memos.updateMemo).not.toHaveBeenCalled();
  });

  it('passes the caller, as the editor, and the expected version on to the repository', async () => {
    memos.findMemoAccess.mockResolvedValue(accessWithCallerRole('ADMIN'));
    memos.updateMemo.mockResolvedValue(publicMemo);

    await memoService.updateMemo('memo-uuid', { title: 'New', expectedVersion: 3 }, 1);

    expect(memos.updateMemo).toHaveBeenCalledWith(
      10,
      { title: 'New', content: undefined, tagNames: undefined },
      1,
      3,
    );
  });

  it('refuses an edit of a memo that has another version by now', async () => {
    memos.findMemoAccess.mockResolvedValue(accessWithCallerRole('ADMIN'));
    memos.updateMemo.mockResolvedValue(null);

    await expect(
      memoService.updateMemo('memo-uuid', { title: 'New', expectedVersion: 1 }, 1),
    ).rejects.toThrow(
      new ConflictError('MEMO_CHANGED', 'This memo was changed since you started editing it'),
    );
  });

  it('answers as for a missing memo when it was deleted during an edit without a version', async () => {
    memos.findMemoAccess.mockResolvedValue(accessWithCallerRole('ADMIN'));
    memos.updateMemo.mockResolvedValue(null);

    await expect(memoService.updateMemo('memo-uuid', { title: 'New' }, 1)).rejects.toThrow(
      new ForbiddenError('MEMO_NO_ACCESS', 'Memo not found or you do not have access to it'),
    );
  });
});

describe('MemoService.listMemoAssignments', () => {
  /** An assignment as the repository returns it. */
  const row = (username: string, at: string, role: 'USER' | 'MOD' | 'ADMIN' = 'USER') => ({
    role,
    assignedAt: new Date(at),
    user: { uuid: `${username}-uuid`, username, displayName: null },
    assignedBy: { uuid: 'alice-uuid', username: 'alice', displayName: 'Alice' },
  });

  it('returns the assignees flattened, oldest first and then by username', async () => {
    memos.findMemoAccess.mockResolvedValue(accessWithCallerRole('USER'));
    memos.listMemoAssignments.mockResolvedValue([
      row('carol', '2026-01-02T00:00:00Z'),
      row('bob', '2026-01-02T00:00:00Z'),
      row('alice', '2026-01-01T00:00:00Z', 'ADMIN'),
    ]);

    const result = await memoService.listMemoAssignments('memo-uuid', 1);

    expect(memos.findMemoAccess).toHaveBeenCalledWith('memo-uuid', 1);
    expect(memos.listMemoAssignments).toHaveBeenCalledWith(10);
    expect(result.map((a) => a.username)).toEqual(['alice', 'bob', 'carol']);
    expect(result[0]).toEqual({
      userUuid: 'alice-uuid',
      username: 'alice',
      displayName: null,
      role: 'ADMIN',
      assignedAt: new Date('2026-01-01T00:00:00Z'),
      assignedByUuid: 'alice-uuid',
      assignedByUsername: 'alice',
      assignedByDisplayName: 'Alice',
    });
  });

  it('lets the author list the assignees without a role on the memo', async () => {
    memos.findMemoAccess.mockResolvedValue(authorAccess(null));
    memos.listMemoAssignments.mockResolvedValue([]);

    expect(await memoService.listMemoAssignments('memo-uuid', 1)).toEqual([]);
  });

  it.each([
    ['does not exist', null],
    ['is not shared with the caller', accessWithCallerRole(null)],
  ])('forbids listing a memo that %s, without telling which', async (_l, access) => {
    memos.findMemoAccess.mockResolvedValue(access);

    await expect(memoService.listMemoAssignments('memo-uuid', 1)).rejects.toThrow(
      new ForbiddenError('MEMO_NO_ACCESS', 'Memo not found or you do not have access to it'),
    );
    expect(memos.listMemoAssignments).not.toHaveBeenCalled();
  });
});

describe('MemoService.removeAssignment', () => {
  type Role = 'USER' | 'MOD' | 'ADMIN';
  const NOT_ALLOWED = new ForbiddenError(
    'ASSIGNMENT_REMOVE_FORBIDDEN',
    "Only the memo's ADMINs, its MODs (for USERs) and whoever assigned the user, with a role at least as high, can remove this assignment",
  );
  const AUTHOR_STAYS = new ForbiddenError(
    'AUTHOR_NOT_REMOVABLE',
    "The memo's author can't be removed from it",
  );

  /** User 2's assignment, made by `assignedById` (the author, 99, by default). */
  const target = (role: Role, assignedById = 99) => ({ userId: 2, assignedById, role });

  /** Removes user 2's assignment as caller 1, with the given access and assignment. */
  const remove = (access: object | null, assignment: object | null) => {
    memos.findMemoAccess.mockResolvedValue(access as never);
    memos.findAssignment.mockResolvedValue(assignment as never);
    memos.removeAssignment.mockResolvedValue(1);
    return memoService.removeAssignment('memo-uuid', 'bob-uuid', 1);
  };

  it.each(['USER', 'MOD', 'ADMIN'] as const)('lets an ADMIN remove a %s', async (role) => {
    await remove(accessWithCallerRole('ADMIN'), target(role));

    expect(memos.findAssignment).toHaveBeenCalledWith(10, 'bob-uuid');
    expect(memos.removeAssignment).toHaveBeenCalledWith(10, 2);
  });

  it('lets a MOD remove a USER', async () => {
    await remove(accessWithCallerRole('MOD'), target('USER'));

    expect(memos.removeAssignment).toHaveBeenCalledWith(10, 2);
  });

  it.each([
    ['MOD', 'MOD'],
    ['MOD', 'ADMIN'],
    ['USER', 'USER'],
  ] as const)('forbids a %s from removing a %s someone else assigned', async (caller, role) => {
    await expect(remove(accessWithCallerRole(caller), target(role))).rejects.toThrow(NOT_ALLOWED);
    expect(memos.removeAssignment).not.toHaveBeenCalled();
  });

  it.each([
    ['USER', 'USER'],
    ['MOD', 'USER'],
    ['MOD', 'MOD'],
    ['ADMIN', 'ADMIN'],
  ] as const)('lets a %s remove a %s assignment they made', async (caller, role) => {
    await remove(accessWithCallerRole(caller), target(role, 1));

    expect(memos.removeAssignment).toHaveBeenCalledWith(10, 2);
  });

  it.each([
    ['USER', 'MOD'],
    ['USER', 'ADMIN'],
    ['MOD', 'ADMIN'],
  ] as const)(
    'forbids a %s from removing a %s assignment they made, as that role is higher',
    async (caller, role) => {
      await expect(remove(accessWithCallerRole(caller), target(role, 1))).rejects.toThrow(
        NOT_ALLOWED,
      );
      expect(memos.removeAssignment).not.toHaveBeenCalled();
    },
  );

  it.each(['USER', 'MOD', 'ADMIN'] as const)('lets a %s leave the memo', async (role) => {
    await remove(accessWithCallerRole(role), { userId: 1, assignedById: 99, role });

    expect(memos.removeAssignment).toHaveBeenCalledWith(10, 1);
  });

  it('forbids an ADMIN from removing the author’s assignment', async () => {
    await expect(
      remove(accessWithCallerRole('ADMIN'), { userId: 99, assignedById: 99, role: 'ADMIN' }),
    ).rejects.toThrow(AUTHOR_STAYS);
    expect(memos.removeAssignment).not.toHaveBeenCalled();
  });

  it.each(['USER', 'MOD', 'ADMIN'] as const)(
    'forbids the author from leaving, even with the %s role',
    async (role) => {
      await expect(
        remove(authorAccess(role), { userId: 1, assignedById: 1, role }),
      ).rejects.toThrow(AUTHOR_STAYS);
      expect(memos.removeAssignment).not.toHaveBeenCalled();
    },
  );

  it('gives the author no extra say over others’ assignments', async () => {
    await expect(remove(authorAccess('USER'), target('USER'))).rejects.toThrow(NOT_ALLOWED);
  });

  it('returns 404 when the user is not assigned', async () => {
    await expect(remove(accessWithCallerRole('ADMIN'), null)).rejects.toThrow(
      new NotFoundError('NOT_ASSIGNED', 'The user is not assigned to the memo'),
    );
    expect(memos.removeAssignment).not.toHaveBeenCalled();
  });

  it('returns 404 when the assignment disappears before it is removed', async () => {
    memos.findMemoAccess.mockResolvedValue(accessWithCallerRole('ADMIN'));
    memos.findAssignment.mockResolvedValue(target('USER'));
    memos.removeAssignment.mockResolvedValue(0);

    await expect(memoService.removeAssignment('memo-uuid', 'bob-uuid', 1)).rejects.toThrow(
      new NotFoundError('NOT_ASSIGNED', 'The user is not assigned to the memo'),
    );
  });

  it.each([
    ['does not exist', null],
    ['is not shared with the caller', accessWithCallerRole(null)],
  ])('forbids removing from a memo that %s, before looking up the user', async (_l, access) => {
    await expect(remove(access, target('USER'))).rejects.toThrow(
      new ForbiddenError('MEMO_NO_ACCESS', 'Memo not found or you do not have access to it'),
    );
    expect(memos.findAssignment).not.toHaveBeenCalled();
    expect(memos.removeAssignment).not.toHaveBeenCalled();
  });
});

describe('MemoService.deleteMemo', () => {
  it('lets an ADMIN delete the memo', async () => {
    memos.findMemoAccess.mockResolvedValue(accessWithCallerRole('ADMIN'));

    await memoService.deleteMemo('memo-uuid', 1);

    expect(memos.findMemoAccess).toHaveBeenCalledWith('memo-uuid', 1);
    expect(memos.deleteMemo).toHaveBeenCalledWith(10);
  });

  it.each(['USER', 'MOD', null] as const)(
    'lets the author delete the memo, even with role %s on it',
    async (role) => {
      memos.findMemoAccess.mockResolvedValue(authorAccess(role));

      await memoService.deleteMemo('memo-uuid', 1);

      expect(memos.deleteMemo).toHaveBeenCalledWith(10);
    },
  );

  it.each(['USER', 'MOD'] as const)('forbids a %s who is not the author', async (role) => {
    memos.findMemoAccess.mockResolvedValue(accessWithCallerRole(role));

    await expect(memoService.deleteMemo('memo-uuid', 1)).rejects.toThrow(
      new ForbiddenError(
        'MEMO_DELETE_FORBIDDEN',
        "Only the memo's author and ADMINs can delete it",
      ),
    );
    expect(memos.deleteMemo).not.toHaveBeenCalled();
  });

  it.each([
    ['does not exist', null],
    ['is not shared with the caller', accessWithCallerRole(null)],
  ])('forbids deleting a memo that %s, without telling which', async (_l, access) => {
    memos.findMemoAccess.mockResolvedValue(access);

    await expect(memoService.deleteMemo('memo-uuid', 1)).rejects.toThrow(
      new ForbiddenError('MEMO_NO_ACCESS', 'Memo not found or you do not have access to it'),
    );
    expect(memos.deleteMemo).not.toHaveBeenCalled();
  });
});

describe('MemoService.assignMemoToUser', () => {
  it('looks up the memo by uuid together with the caller’s own role', async () => {
    memos.findMemoAccess.mockResolvedValue(accessWithCallerRole('ADMIN'));
    users.findIdByUuid.mockResolvedValue(2);
    memos.assignMemoToUser.mockResolvedValue(publicLink);

    await memoService.assignMemoToUser('memo-uuid', 'bob-uuid', 1);

    expect(memos.findMemoAccess).toHaveBeenCalledWith('memo-uuid', 1);
  });

  it('forbids assigning a memo deleted after the access check, like a missing one', async () => {
    memos.findMemoAccess.mockResolvedValue(accessWithCallerRole('ADMIN'));
    users.findIdByUuid.mockResolvedValue(2);
    memos.assignMemoToUser.mockResolvedValue(null);

    await expect(memoService.assignMemoToUser('memo-uuid', 'bob-uuid', 1)).rejects.toThrow(
      new ForbiddenError('MEMO_NO_ACCESS', 'Memo not found or you do not have access to it'),
    );
  });

  it('forbids assigning a memo that does not exist', async () => {
    memos.findMemoAccess.mockResolvedValue(null);

    await expect(memoService.assignMemoToUser('memo-uuid', 'bob-uuid', 1)).rejects.toThrow(
      new ForbiddenError('MEMO_NO_ACCESS', 'Memo not found or you do not have access to it'),
    );
    expect(memos.assignMemoToUser).not.toHaveBeenCalled();
  });

  it('answers a caller who is not assigned to the memo as if it did not exist', async () => {
    memos.findMemoAccess.mockResolvedValue(accessWithCallerRole(null));

    await expect(memoService.assignMemoToUser('memo-uuid', 'bob-uuid', 1)).rejects.toThrow(
      new ForbiddenError('MEMO_NO_ACCESS', 'Memo not found or you do not have access to it'),
    );
    expect(users.findIdByUuid).not.toHaveBeenCalled();
    expect(memos.assignMemoToUser).not.toHaveBeenCalled();
  });

  it('forbids a caller with the USER role on the memo before looking up the target', async () => {
    memos.findMemoAccess.mockResolvedValue(accessWithCallerRole('USER'));

    await expect(memoService.assignMemoToUser('memo-uuid', 'bob-uuid', 1)).rejects.toThrow(
      new ForbiddenError(
        'MEMO_ASSIGN_FORBIDDEN',
        'Only users with sufficient permissions can assign memos to other users',
      ),
    );
    expect(users.findIdByUuid).not.toHaveBeenCalled();
    expect(memos.assignMemoToUser).not.toHaveBeenCalled();
  });

  it('returns 404 when the target user does not exist', async () => {
    memos.findMemoAccess.mockResolvedValue(accessWithCallerRole('ADMIN'));
    users.findIdByUuid.mockResolvedValue(null);

    await expect(memoService.assignMemoToUser('memo-uuid', 'missing', 1)).rejects.toThrow(
      new NotFoundError('USER_NOT_FOUND', 'User not found'),
    );
    expect(memos.assignMemoToUser).not.toHaveBeenCalled();
  });

  it('reports a user who is already assigned as a conflict', async () => {
    memos.findMemoAccess.mockResolvedValue(accessWithCallerRole('ADMIN'));
    users.findIdByUuid.mockResolvedValue(2);
    memos.assignMemoToUser.mockRejectedValue(
      prismaError('P2002', 'Unique constraint failed on PRIMARY'),
    );

    await expect(memoService.assignMemoToUser('memo-uuid', 'bob-uuid', 1)).rejects.toThrow(
      new ConflictError('ALREADY_ASSIGNED', 'The user is already assigned to the memo'),
    );
  });

  it('passes other database errors through unchanged', async () => {
    const fkError = prismaError('P2003', 'Foreign key constraint violated');
    memos.findMemoAccess.mockResolvedValue(accessWithCallerRole('ADMIN'));
    users.findIdByUuid.mockResolvedValue(2);
    memos.assignMemoToUser.mockRejectedValue(fkError);

    await expect(memoService.assignMemoToUser('memo-uuid', 'bob-uuid', 1)).rejects.toBe(fkError);
  });

  it.each(['MOD', 'ADMIN'] as const)(
    'allows a caller with the %s role to assign as USER by default',
    async (role) => {
      memos.findMemoAccess.mockResolvedValue(accessWithCallerRole(role));
      users.findIdByUuid.mockResolvedValue(2);
      memos.assignMemoToUser.mockResolvedValue(publicLink);

      expect(await memoService.assignMemoToUser('memo-uuid', 'bob-uuid', 1)).toEqual(linkDto);
      expect(users.findIdByUuid).toHaveBeenCalledWith('bob-uuid');
      expect(memos.assignMemoToUser).toHaveBeenCalledWith(10, 2, 1, 'USER');
    },
  );

  it.each(['USER', 'MOD', 'ADMIN'] as const)('lets an ADMIN assign the %s role', async (role) => {
    memos.findMemoAccess.mockResolvedValue(accessWithCallerRole('ADMIN'));
    users.findIdByUuid.mockResolvedValue(2);
    memos.assignMemoToUser.mockResolvedValue({ ...publicLink, role });

    expect(await memoService.assignMemoToUser('memo-uuid', 'bob-uuid', 1, role)).toEqual({
      ...linkDto,
      role,
    });
    expect(memos.assignMemoToUser).toHaveBeenCalledWith(10, 2, 1, role);
  });

  it('lets a MOD assign the USER role explicitly', async () => {
    memos.findMemoAccess.mockResolvedValue(accessWithCallerRole('MOD'));
    users.findIdByUuid.mockResolvedValue(2);
    memos.assignMemoToUser.mockResolvedValue(publicLink);

    await memoService.assignMemoToUser('memo-uuid', 'bob-uuid', 1, 'USER');

    expect(memos.assignMemoToUser).toHaveBeenCalledWith(10, 2, 1, 'USER');
  });

  it.each(['MOD', 'ADMIN'] as const)(
    'forbids a MOD from assigning the %s role before looking up the target',
    async (role) => {
      memos.findMemoAccess.mockResolvedValue(accessWithCallerRole('MOD'));

      await expect(memoService.assignMemoToUser('memo-uuid', 'bob-uuid', 1, role)).rejects.toThrow(
        new ForbiddenError(
          'ROLE_NOT_ASSIGNABLE',
          `Only the memo's ADMINs can assign the ${role} role`,
        ),
      );
      expect(users.findIdByUuid).not.toHaveBeenCalled();
      expect(memos.assignMemoToUser).not.toHaveBeenCalled();
    },
  );

  it('forbids a USER on the memo even when assigning the USER role', async () => {
    memos.findMemoAccess.mockResolvedValue(accessWithCallerRole('USER'));

    await expect(memoService.assignMemoToUser('memo-uuid', 'bob-uuid', 1, 'USER')).rejects.toThrow(
      new ForbiddenError(
        'MEMO_ASSIGN_FORBIDDEN',
        'Only users with sufficient permissions can assign memos to other users',
      ),
    );
    expect(memos.assignMemoToUser).not.toHaveBeenCalled();
  });
});
