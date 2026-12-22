import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import type { User } from '../../generated/prisma/client';
import { memoRepository } from '../../repositories/memo.repository';
import { userRepository } from '../../repositories/user.repository';
import { prisma, seedRefreshToken, seedUser, snapshotDb } from '../helpers/test-db';

const PUBLIC_USER_KEYS = [
  'createdAt',
  'currency',
  'displayName',
  'email',
  'role',
  'username',
  'uuid',
];

let alice: User;

afterEach(() => {
  // Also when a test fails before it restores its spy.
  vi.restoreAllMocks();
});

beforeEach(async () => {
  alice = await seedUser({
    username: 'alice',
    password: 'alice-hash',
    email: 'alice@example.com',
    displayName: 'Alice',
  });
});

describe('UserRepository', () => {
  describe('createUser', () => {
    it('stores the user and returns only public fields', async () => {
      const created = await userRepository.createUser({
        username: 'bob',
        password: 'bob-hash',
        email: 'bob@example.com',
      });

      expect(Object.keys(created).sort()).toEqual(PUBLIC_USER_KEYS);
      expect(created).toMatchObject({ username: 'bob', role: 'USER', displayName: null });
      expect(await userRepository.findCredentialsByUsername('bob')).toMatchObject({
        id: expect.any(Number),
        password: 'bob-hash',
      });
    });

    it.each([
      ['username', { username: 'alice', email: 'other@example.com' }],
      ['email', { username: 'other', email: 'alice@example.com' }],
    ])('rejects a taken %s', async (_label, data) => {
      await expect(userRepository.createUser({ ...data, password: 'hash' })).rejects.toMatchObject({
        code: 'P2002',
      });
    });

    it.each(['ALICE', 'Alice', 'ålice'])(
      'accepts %s next to alice: usernames are compared byte for byte',
      async (username) => {
        const created = await userRepository.createUser({
          username,
          password: 'hash',
          email: 'other@example.com',
        });

        expect(created.username).toBe(username);
        expect(await userRepository.findCredentialsByUsername(username)).toMatchObject({
          id: expect.any(Number),
          password: 'hash',
        });
        expect(await userRepository.findCredentialsByUsername('alice')).toMatchObject({
          id: alice.id,
          password: 'alice-hash',
        });
      },
    );
  });

  it('stores every text column of the users table as utf8mb4_bin', async () => {
    // Set for the whole table by the migration 20261202120000_users_table_binary, so that the
    // MODIFY Prisma generates for a changed column keeps it. See "Migrations" in the README.
    const columns = await prisma.$queryRaw<{ name: string; collation: string }[]>`
      SELECT COLUMN_NAME AS name, COLLATION_NAME AS collation
      FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLLATION_NAME IS NOT NULL
      ORDER BY COLUMN_NAME`;
    const [table] = await prisma.$queryRaw<{ collation: string }[]>`
      SELECT TABLE_COLLATION AS collation
      FROM information_schema.TABLES
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users'`;

    expect(table.collation).toBe('utf8mb4_bin');
    expect(columns.map((c) => c.name)).toEqual(
      expect.arrayContaining(['displayName', 'email', 'username', 'uuid']),
    );
    expect(columns.filter((c) => c.collation !== 'utf8mb4_bin')).toEqual([]);
  });

  describe('findById', () => {
    it('returns only public fields', async () => {
      const found = await userRepository.findById(alice.id);

      expect(Object.keys(found!).sort()).toEqual(PUBLIC_USER_KEYS);
      expect(found).toMatchObject({ uuid: alice.uuid, username: 'alice', displayName: 'Alice' });
    });

    it('returns null for an unknown id', async () => {
      expect(await userRepository.findById(alice.id + 1000)).toBeNull();
    });
  });

  it('findIdByUuid resolves a uuid in either case to the internal id, or null', async () => {
    expect(await userRepository.findIdByUuid(alice.uuid)).toBe(alice.id);
    expect(await userRepository.findIdByUuid(alice.uuid.toUpperCase())).toBe(alice.id);
    expect(await userRepository.findIdByUuid('00000000-0000-4000-8000-000000000000')).toBeNull();
  });

  it('findIdByUuid finds no account whose email address is not confirmed', async () => {
    const pending = await seedUser({ emailVerifiedAt: null });

    expect(await userRepository.findIdByUuid(pending.uuid)).toBeNull();
  });

  it('findCredentialsByUsername returns the ids, password hash, email and confirmation, or null', async () => {
    expect(await userRepository.findCredentialsByUsername('alice')).toEqual({
      id: alice.id,
      uuid: alice.uuid,
      password: 'alice-hash',
      email: 'alice@example.com',
      emailVerifiedAt: alice.emailVerifiedAt,
    });
    expect(alice.emailVerifiedAt).toEqual(expect.any(Date));
    expect(await userRepository.findCredentialsByUsername('ALICE')).toBeNull();
    expect(await userRepository.findCredentialsByUsername('bob')).toBeNull();
  });

  it('findCredentialsById returns only the id, password hash, username and email, or null', async () => {
    expect(await userRepository.findCredentialsById(alice.id)).toEqual({
      id: alice.id,
      password: 'alice-hash',
      username: alice.username,
      email: alice.email,
    });
    expect(await userRepository.findCredentialsById(alice.id + 1000)).toBeNull();
  });

  describe('updatePassword', () => {
    const familiesOf = async (userId: number) =>
      (await prisma.refreshToken.findMany({ where: { userId }, orderBy: { id: 'asc' } })).map(
        (t) => t.familyId,
      );

    it('stores the hash and deletes the user’s other logins, keeping the one named', async () => {
      const bob = await seedUser({ username: 'bob' });
      await seedRefreshToken(alice, { familyId: 'kept' });
      await seedRefreshToken(alice, { familyId: 'kept' });
      await seedRefreshToken(alice, { familyId: 'other' });
      await seedRefreshToken(bob, { familyId: 'bobs' });

      expect(
        await userRepository.updatePassword(alice.id, 'new-hash', { keepFamilyId: 'kept' }),
      ).toBe(true);

      expect((await userRepository.findCredentialsById(alice.id))?.password).toBe('new-hash');
      expect(await familiesOf(alice.id)).toEqual(['kept', 'kept']);
      expect(await familiesOf(bob.id)).toEqual(['bobs']);
    });

    it('deletes every login of the user when none is kept', async () => {
      await seedRefreshToken(alice);

      await userRepository.updatePassword(alice.id, 'new-hash', { keepFamilyId: null });

      expect(await familiesOf(alice.id)).toEqual([]);
    });

    it('keeps every login without a sign-out', async () => {
      await seedRefreshToken(alice, { familyId: 'phone' });

      await userRepository.updatePassword(alice.id, 'new-hash');

      expect(await familiesOf(alice.id)).toEqual(['phone']);
    });

    it('returns false, and changes nothing, for a user that is gone', async () => {
      await seedRefreshToken(alice);

      expect(
        await userRepository.updatePassword(alice.id + 1000, 'new-hash', { keepFamilyId: null }),
      ).toBe(false);
      expect(await familiesOf(alice.id)).toHaveLength(1);
    });
  });

  describe('searchUsers', () => {
    const search = async (search?: string, limit = 20, offset = 0) =>
      (await userRepository.searchUsers({ excludeId: alice.id, search, limit, offset })).map(
        (u) => u.username,
      );

    beforeEach(async () => {
      await seedUser({ username: 'carol', displayName: 'Carol Smith' });
      await seedUser({ username: 'bob', displayName: null });
      await seedUser({ username: 'Dave', displayName: 'Ålice Ödegaard' });
    });

    it('returns user summaries of everyone but the caller, ordered by username ignoring case', async () => {
      const found = await userRepository.searchUsers({ excludeId: alice.id, limit: 20, offset: 0 });

      expect(found.map((u) => Object.keys(u).sort())).toEqual(
        Array(3).fill(['displayName', 'username', 'uuid']),
      );
      // Binary order would put Dave first.
      expect(found.map((u) => u.username)).toEqual(['bob', 'carol', 'Dave']);
    });

    it('matches the username or the display name, ignoring case and accents', async () => {
      expect(await search('SMITH')).toEqual(['carol']);
      expect(await search('ödegaard')).toEqual(['Dave']);
      expect(await search('BO')).toEqual(['bob']);
      // utf8mb4_unicode_ci compares Å like A, so the caller's own name finds Dave.
      expect(await search('alice')).toEqual(['Dave']);
    });

    it('pages with limit and offset', async () => {
      expect(await search(undefined, 2, 0)).toEqual(['bob', 'carol']);
      expect(await search(undefined, 2, 2)).toEqual(['Dave']);
    });

    it('finds and orders usernames that differ only in case, ignoring case', async () => {
      await seedUser({ username: 'CAROL' });
      await seedUser({ username: 'Carol' });

      // Equal ignoring case, they are ordered by their bytes: uppercase first.
      expect(await search('carol')).toEqual(['CAROL', 'Carol', 'carol']);
      expect(await search()).toEqual(['bob', 'CAROL', 'Carol', 'carol', 'Dave']);
    });

    it('matches LIKE wildcards in the search literally', async () => {
      await seedUser({ username: '100%_sure', displayName: 'back\\slash' });

      expect(await search('%')).toEqual(['100%_sure']);
      expect(await search('_')).toEqual(['100%_sure']);
      expect(await search('0%_')).toEqual(['100%_sure']);
      expect(await search('\\')).toEqual(['100%_sure']);
      expect(await search('a_e')).toEqual([]);
    });
  });

  describe('searchUsersWithRoles', () => {
    it('returns the role with the summary, and matches LIKE wildcards literally', async () => {
      await seedUser({ username: '100%_sure', role: 'MOD' });
      await seedUser({ username: 'a_e' });

      const found = await userRepository.searchUsersWithRoles({
        search: '%',
        limit: 20,
        offset: 0,
      });

      expect(found.map((u) => Object.keys(u).sort())).toEqual([
        ['displayName', 'role', 'username', 'uuid'],
      ]);
      expect(found[0]).toMatchObject({ username: '100%_sure', role: 'MOD' });
    });
  });

  describe('setRole', () => {
    it('leaves one admin when the last two demote each other at the same time', async () => {
      const bob = await seedUser({ username: 'bob', role: 'ADMIN' });
      await prisma.user.update({ where: { id: alice.id }, data: { role: 'ADMIN' } });

      const results = await Promise.all([
        userRepository.setRole(alice.uuid, 'USER'),
        userRepository.setRole(bob.uuid, 'USER'),
      ]);

      expect(results.filter((result) => result === 'LAST_ADMIN')).toHaveLength(1);
      expect(await prisma.user.count({ where: { role: 'ADMIN' } })).toBe(1);
    });

    it('keeps only the ADMIN rows locked while it counts them', async () => {
      const carol = await seedUser({ username: 'carol' });
      const zed = await seedUser({ username: 'zed', role: 'ADMIN' });
      let holding!: () => void;
      const held = new Promise<void>((resolve) => (holding = resolve));
      let release!: () => void;
      const released = new Promise<void>((resolve) => (release = resolve));
      // Holds zed's row, the last one, so setRole's locking read stops there, after alice's and
      // carol's.
      const holder = prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM users WHERE id = ${zed.id} FOR UPDATE`;
        holding();
        await released;
      });
      await held;
      const change = userRepository.setRole(carol.uuid, 'MOD');
      await new Promise((resolve) => setTimeout(resolve, 300));

      // Alice is no admin, so her row isn't kept locked: this finishes while setRole waits.
      const updated = await Promise.race([
        prisma.user
          .update({ where: { id: alice.id }, data: { displayName: 'A' } })
          .then(() => true),
        new Promise((resolve) => setTimeout(() => resolve(false), 1000)),
      ]);
      release();
      await holder;

      expect(updated).toBe(true);
      expect(await change).toMatchObject({ username: 'carol', role: 'MOD' });
    });
  });

  describe('deleteUserWithContent', () => {
    it('deletes the user with their memos, assignments and tokens, leaving tags', async () => {
      const bob = await seedUser({ username: 'bob' });
      const own = await memoRepository.createMemo('Alice memo', 'Content', alice.id, ['home']);
      const bobs = await memoRepository.createMemo('Bob memo', 'Content', bob.id, ['work']);
      const bobsId = (await prisma.memo.findUnique({ where: { uuid: bobs.uuid } }))!.id;
      await memoRepository.assignMemoToUser(bobsId, alice.id, bob.id, 'ADMIN');
      await seedRefreshToken(alice);
      await seedRefreshToken(bob);

      expect(await userRepository.deleteUserWithContent(alice.id)).toBe(true);

      expect(await prisma.user.findMany({ select: { username: true } })).toEqual([
        { username: 'bob' },
      ]);
      expect(await prisma.memo.findUnique({ where: { uuid: own.uuid } })).toBeNull();
      expect(await prisma.memoOnUser.findMany({ where: { userId: alice.id } })).toEqual([]);
      expect(await prisma.refreshToken.findMany({ select: { userId: true } })).toEqual([
        { userId: bob.id },
      ]);
      expect((await prisma.tag.findMany()).map((t) => t.name).sort()).toEqual(['home', 'work']);
    });

    it('keeps the memos the user edited but didn’t write, forgetting who edited them', async () => {
      const bob = await seedUser({ username: 'bob' });
      const bobs = await memoRepository.createMemo('Bob memo', 'Content', bob.id);
      const bobsId = (await prisma.memo.findUnique({ where: { uuid: bobs.uuid } }))!.id;
      await memoRepository.updateMemo(bobsId, { title: 'Edited by Alice' }, alice.id);

      expect(await userRepository.deleteUserWithContent(alice.id)).toBe(true);

      expect(await prisma.memo.findUnique({ where: { id: bobsId } })).toMatchObject({
        title: 'Edited by Alice',
        updatedById: null,
      });
    });

    it('returns false when the user is already gone', async () => {
      expect(await userRepository.deleteUserWithContent(alice.id)).toBe(true);
      expect(await userRepository.deleteUserWithContent(alice.id)).toBe(false);
    });

    it('completes when users who share memos are deleted at the same time', async () => {
      // Each pair has written a memo and assigned it to the other. Deleting both users of a
      // pair at once makes the two transactions lock the same assignments in opposite order,
      // and MySQL can roll one back as a deadlock (P2034), which deleteUserWithContent
      // runs again. They may not deadlock at all, so retryOnWriteConflict.db.test.ts forces a
      // real deadlock to test the retry itself.
      const users: User[] = [];
      for (let i = 0; i < 5; i++) {
        const [author, assignee] = [await seedUser(), await seedUser()];
        for (const [from, to] of [
          [author, assignee],
          [assignee, author],
        ]) {
          const memo = await memoRepository.createMemo('Memo', 'Content', from.id);
          const memoId = (await prisma.memo.findUnique({ where: { uuid: memo.uuid } }))!.id;
          await memoRepository.assignMemoToUser(memoId, to.id, from.id, 'USER');
        }
        users.push(author, assignee);
      }

      const deleted = await Promise.all(
        users.map((user) => userRepository.deleteUserWithContent(user.id)),
      );

      expect(deleted).toEqual(users.map(() => true));
      expect(await prisma.memo.count()).toBe(0);
      expect(await prisma.memoOnUser.count()).toBe(0);
    });

    it('deletes unrelated users at the same time without deadlocks', async () => {
      // Each user has a memo, so each deletion removes assignments. When one delete covered
      // both assignment columns with an OR, 100 such deletions needed about 35 retries on
      // MySQL 8.0, and about 10 failed even after them.
      const users = [alice];
      for (let i = 0; i < 19; i++) users.push(await seedUser());
      for (const user of users) await memoRepository.createMemo('Memo', 'Content', user.id);
      const transactions = vi.spyOn(prisma, '$transaction');

      const deleted = await Promise.all(
        users.map((user) => userRepository.deleteUserWithContent(user.id)),
      );
      const runs = transactions.mock.calls.length;
      expect(deleted).toEqual(users.map(() => true));
      // One transaction each: none was rolled back and run again.
      expect(runs).toBe(users.length);
      expect(await prisma.memoOnUser.count()).toBe(0);
    });
  });

  describe('confirming email addresses', () => {
    const RIGHT = 'r'.repeat(128);
    const WRONG = 'w'.repeat(128);
    const MINUTE = 60 * 1000;

    /** An account waiting for the code RIGHT, which expires in `minutes`. */
    const seedPending = (minutes = 10, overrides: Partial<User> = {}) =>
      seedUser({
        emailVerifiedAt: null,
        emailCodeHash: RIGHT,
        emailCodeExpiresAt: new Date(Date.now() + minutes * MINUTE),
        ...overrides,
      });

    const reload = (user: User) => prisma.user.findUniqueOrThrow({ where: { id: user.id } });

    it('useEmailCode confirms the address with the right code and clears it', async () => {
      const bob = await seedPending();

      expect(await userRepository.useEmailCode(bob.id, RIGHT, 5)).toBe('VERIFIED');
      expect(await reload(bob)).toMatchObject({
        emailVerifiedAt: expect.any(Date),
        emailCodeHash: null,
        emailCodeExpiresAt: null,
        emailCodeAttempts: 0,
      });
      // Again, say from another tab: still confirmed.
      expect(await userRepository.useEmailCode(bob.id, WRONG, 5)).toBe('VERIFIED');
    });

    it('useEmailCode counts wrong codes, and after the last try refuses even the right one', async () => {
      const bob = await seedPending();

      for (let i = 0; i < 5; i++) {
        expect(await userRepository.useEmailCode(bob.id, WRONG, 5)).toBe('INVALID');
      }
      expect(await userRepository.useEmailCode(bob.id, RIGHT, 5)).toBe('EXPIRED');
      expect(await reload(bob)).toMatchObject({ emailVerifiedAt: null, emailCodeAttempts: 5 });
    });

    it('useEmailCode refuses an expired code, and an account without one', async () => {
      const expired = await seedPending(-1);
      const none = await seedPending(10, { emailCodeHash: null, emailCodeExpiresAt: null });

      expect(await userRepository.useEmailCode(expired.id, RIGHT, 5)).toBe('EXPIRED');
      expect(await userRepository.useEmailCode(none.id, RIGHT, 5)).toBe('EXPIRED');
      expect(await reload(expired)).toMatchObject({ emailVerifiedAt: null, emailCodeAttempts: 0 });
    });

    it('useEmailCode spends no more tries than allowed on guesses sent at once', async () => {
      const bob = await seedPending();

      const results = await Promise.all(
        Array.from({ length: 10 }, () => userRepository.useEmailCode(bob.id, WRONG, 5)),
      );

      expect(results.filter((r) => r === 'INVALID')).toHaveLength(5);
      expect(results.filter((r) => r === 'EXPIRED')).toHaveLength(5);
      expect((await reload(bob)).emailCodeAttempts).toBe(5);
    });

    it('replaceEmailCode replaces a code sent long enough ago, with no tries spent', async () => {
      const bob = await seedPending(10, { emailCodeAttempts: 3 });
      const expiresAt = new Date(Date.now() + 15 * MINUTE);

      // The current code expires in 10 minutes: sent 5 minutes ago, before the 14-minute mark.
      expect(
        await userRepository.replaceEmailCode(
          bob.id,
          WRONG,
          expiresAt,
          new Date(Date.now() + 14 * MINUTE),
        ),
      ).toBe(true);
      expect(await reload(bob)).toMatchObject({
        emailCodeHash: WRONG,
        emailCodeExpiresAt: expiresAt,
        emailCodeAttempts: 0,
      });
    });

    it('replaceEmailCode keeps a code sent too recently, and never touches a confirmed account', async () => {
      const recent = await seedPending(14.5);
      const confirmed = await seedUser();
      const cutoff = new Date(Date.now() + 14 * MINUTE);
      const expiresAt = new Date(Date.now() + 15 * MINUTE);

      expect(await userRepository.replaceEmailCode(recent.id, WRONG, expiresAt, cutoff)).toBe(
        false,
      );
      expect(await userRepository.replaceEmailCode(confirmed.id, WRONG, expiresAt, cutoff)).toBe(
        false,
      );
      expect((await reload(recent)).emailCodeHash).toBe(RIGHT);
      expect((await reload(confirmed)).emailCodeHash).toBeNull();
    });

    it('replaceEmailCode gives a code to an account that has none', async () => {
      const bob = await seedPending(10, { emailCodeHash: null, emailCodeExpiresAt: null });
      const expiresAt = new Date(Date.now() + 15 * MINUTE);

      expect(
        await userRepository.replaceEmailCode(
          bob.id,
          RIGHT,
          expiresAt,
          new Date(Date.now() + 14 * MINUTE),
        ),
      ).toBe(true);
    });

    it('deleteStaleUnverified deletes only unconfirmed accounts older than the cutoff', async () => {
      const dayAgo = new Date(Date.now() - 25 * 60 * MINUTE);
      await seedPending(10, { username: 'stale', email: 'stale@example.com', createdAt: dayAgo });
      await seedPending(10, { username: 'other', email: 'taken@example.com', createdAt: dayAgo });
      await seedPending(10, { username: 'fresh', email: 'fresh@example.com' });
      await seedUser({ username: 'kept', email: 'kept@example.com', createdAt: dayAgo });
      const cutoff = new Date(Date.now() - 24 * 60 * MINUTE);

      await userRepository.deleteStaleUnverified('stale', 'taken@example.com', cutoff);
      await userRepository.deleteStaleUnverified('fresh', 'kept@example.com', cutoff);

      const left = await prisma.user.findMany({
        select: { username: true },
        orderBy: { username: 'asc' },
      });
      expect(left.map((u) => u.username)).toEqual(['alice', 'fresh', 'kept']);
    });

    it('replaceUnverified creates the user in place of the unconfirmed account', async () => {
      const bob = await seedPending(10, { username: 'bob', email: 'bbo@example.com' });

      const created = await userRepository.replaceUnverified(bob.uuid, {
        username: 'bob',
        password: 'hash',
        email: 'bob@example.com',
      });

      expect(Object.keys(created).sort()).toEqual(PUBLIC_USER_KEYS);
      expect(created.uuid).not.toBe(bob.uuid);
      expect(await prisma.user.findUnique({ where: { id: bob.id } })).toBeNull();
      expect(await prisma.user.count({ where: { username: 'bob' } })).toBe(1);
    });

    it('replaceUnverified changes nothing for a taken email or a confirmed account', async () => {
      const bob = await seedPending(10, { username: 'bob' });
      const before = await snapshotDb();

      await expect(
        userRepository.replaceUnverified(bob.uuid, {
          username: 'bob',
          password: 'hash',
          email: alice.email,
        }),
      ).rejects.toMatchObject({ code: 'P2002' });
      await expect(
        userRepository.replaceUnverified(alice.uuid, {
          username: 'alice',
          password: 'hash',
          email: 'new@example.com',
        }),
      ).rejects.toMatchObject({ code: 'P2002' });

      expect(await snapshotDb()).toEqual(before);
    });

    it('deleteUnverified deletes the account only while it is unconfirmed', async () => {
      const bob = await seedPending(10, { username: 'bob' });

      await userRepository.deleteUnverified(bob.uuid);
      await userRepository.deleteUnverified(alice.uuid);

      expect(await userRepository.findCredentialsByUsername('bob')).toBeNull();
      expect(await userRepository.findCredentialsByUsername('alice')).not.toBeNull();
    });

    it('confirmPendingEmails confirms every account waiting for its code', async () => {
      const bob = await seedPending();
      const before = (await reload(alice)).emailVerifiedAt;

      await userRepository.confirmPendingEmails();

      expect(await reload(bob)).toMatchObject({
        emailVerifiedAt: expect.any(Date),
        emailCodeHash: null,
        emailCodeExpiresAt: null,
      });
      expect((await reload(alice)).emailVerifiedAt).toEqual(before);
    });

    it('searchUsers leaves out accounts that are not confirmed', async () => {
      await seedPending(10, { username: 'pending' });
      await seedUser({ username: 'confirmed' });

      const found = await userRepository.searchUsers({ excludeId: alice.id, limit: 20, offset: 0 });

      expect(found.map((u) => u.username)).toEqual(['confirmed']);
    });
  });
});
