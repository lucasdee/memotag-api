# Error codes

Every error response of the API carries a stable `code` next to its English `message`. This document lists the codes, and explains why they exist, how they are defined and typed, how to add one, and what we learned building it.

The codes exist mainly for [memotag-pwa](https://github.com/lucasdee/memotag-pwa), which shows the API's errors in English or Polish. Its side of the feature is in its [docs/i18n.md](https://github.com/lucasdee/memotag-pwa/blob/main/docs/i18n.md).

## Why codes

Before the codes, an error was only `{ message }` in English. A client could tell errors apart only by matching that text:

- The PWA's register page decided whether a 409 belonged to the username or the email field by looking for "username" in the message.
- A Polish UI couldn't show the API's errors in Polish without keeping a copy of every English message as a lookup key.

A code is a name for a situation. Clients branch on it and word it themselves; the `message` stays for people reading responses and logs, and may be reworded at any time.

## The response body

Every error has the same shape, `ErrorResponse` in `src/dtos/error.dto.ts`:

```json
{ "code": "INCORRECT_PASSWORD", "message": "Incorrect password" }
```

A 422 `VALIDATION_FAILED` adds `details`, the invalid fields keyed like `body.title`, as tsoa reports them:

```json
{
  "code": "VALIDATION_FAILED",
  "message": "Validation failed",
  "details": {
    "body.title": {
      "message": "Please provide a title that is at least 3 characters long",
      "value": "a"
    }
  }
}
```

`details` carry English messages and no codes of their own: tsoa doesn't say which rule failed. Clients show them as they come. The PWA checks the same rules before sending, so its users rarely see them.

## The codes

The codes are the `ErrorCode` type in `src/errors.ts`, and in the OpenAPI spec and `generated/api.ts`:

| Status | Code                                        | When                                                                                                       |
| ------ | ------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| 400    | `VALUE_TOO_LONG`                            | A value is too long for the database                                                                       |
| 400    | `REFERENCE_MISSING`                         | Something the request refers to was deleted meanwhile                                                      |
| 4xx    | `BAD_REQUEST`                               | The request itself is malformed, e.g. invalid JSON or a body that is too large                             |
| 401    | `TOKEN_MISSING`                             | No access token was sent                                                                                   |
| 401    | `TOKEN_INVALID`                             | The access token is invalid or expired                                                                     |
| 401    | `REFRESH_TOKEN_MISSING`                     | No refresh token cookie was sent                                                                           |
| 401    | `REFRESH_TOKEN_INVALID`                     | The refresh token is invalid, unknown (revoked), or belongs to another user                                |
| 401    | `REFRESH_TOKEN_REUSED`                      | The refresh token was already used                                                                         |
| 401    | `REFRESH_TOKEN_EXPIRED`                     | The refresh token has expired                                                                              |
| 401    | `INVALID_CREDENTIALS`                       | Wrong username or password at login                                                                        |
| 403    | `REGISTRATION_CLOSED`                       | Registration is turned off                                                                                 |
| 403    | `EMAIL_NOT_VERIFIED`                        | Right password at login, but the account's email address isn't confirmed yet                               |
| 403    | `VERIFICATION_CODE_INVALID`                 | Wrong code when confirming an email address                                                                |
| 403    | `VERIFICATION_CODE_EXPIRED`                 | The code that confirms an email address has expired, its tries are used up, or there is none               |
| 403    | `INCORRECT_PASSWORD`                        | Wrong password when deleting your account or changing your password                                        |
| 403    | `SETTINGS_ADMIN_ONLY`                       | Only global `ADMIN`s may change the system settings                                                        |
| 403    | `TOKENS_ADMIN_ONLY`                         | Only global `ADMIN`s may revoke expired tokens                                                             |
| 403    | `ROLES_ADMIN_ONLY`                          | Only global `ADMIN`s may list or change global roles                                                       |
| 403    | `CATALOG_MOD_ONLY`                          | Only global `MOD`s and `ADMIN`s may change the shopping categories and `SYSTEM` products                   |
| 403    | `MEMO_NO_ACCESS`                            | The memo doesn't exist, or you have no access to it                                                        |
| 403    | `MEMO_EDIT_FORBIDDEN`                       | Your role doesn't allow editing the memo                                                                   |
| 403    | `MEMO_DELETE_FORBIDDEN`                     | Your role doesn't allow deleting the memo                                                                  |
| 403    | `MEMO_ASSIGN_FORBIDDEN`                     | Your role doesn't allow assigning the memo                                                                 |
| 403    | `ROLE_NOT_ASSIGNABLE`                       | Your role doesn't allow assigning that role                                                                |
| 403    | `AUTHOR_NOT_REMOVABLE`                      | The author's assignment can't be removed                                                                   |
| 403    | `ASSIGNMENT_REMOVE_FORBIDDEN`               | Your role doesn't allow removing that assignment                                                           |
| 403    | `SHOPPING_LIST_NO_ACCESS`                   | The shopping list doesn't exist, or you have no access to it                                               |
| 403    | `SHOPPING_LIST_EDIT_FORBIDDEN`              | Your role doesn't allow editing the shopping list                                                          |
| 403    | `SHOPPING_LIST_DELETE_FORBIDDEN`            | Your role doesn't allow deleting the shopping list                                                         |
| 403    | `SHOPPING_LIST_ASSIGN_FORBIDDEN`            | Your role doesn't allow assigning the shopping list                                                        |
| 403    | `SHOPPING_LIST_ROLE_NOT_ASSIGNABLE`         | Your role on the shopping list doesn't allow assigning that role                                           |
| 403    | `SHOPPING_LIST_AUTHOR_NOT_REMOVABLE`        | The shopping list's author's assignment can't be removed                                                   |
| 403    | `SHOPPING_LIST_ASSIGNMENT_REMOVE_FORBIDDEN` | Your role doesn't allow removing that assignment to the shopping list                                      |
| 404    | `ROUTE_NOT_FOUND`                           | No such endpoint                                                                                           |
| 404    | `USER_NOT_FOUND`                            | The user doesn't exist                                                                                     |
| 404    | `NOT_ASSIGNED`                              | The user isn't assigned to the memo                                                                        |
| 404    | `SHOPPING_LIST_NOT_ASSIGNED`                | The user isn't assigned to the shopping list                                                               |
| 404    | `SHOPPING_LIST_ITEM_NOT_FOUND`              | The shopping list has no such item                                                                         |
| 404    | `CATEGORY_NOT_FOUND`                        | The shopping category doesn't exist                                                                        |
| 404    | `PRODUCT_NOT_FOUND`                         | The product doesn't exist, or is another user's own                                                        |
| 404    | `RESOURCE_NOT_FOUND`                        | Something the request needs was deleted meanwhile                                                          |
| 409    | `USERNAME_TAKEN`                            | The username is already taken                                                                              |
| 409    | `DUPLICATE_VALUE`                           | A value that must be unique is already used, such as a registered email address                            |
| 409    | `MEMO_CHANGED`                              | The memo changed since the `expectedVersion` the edit was made to                                          |
| 409    | `ALREADY_ASSIGNED`                          | The user is already assigned to the memo                                                                   |
| 409    | `SHOPPING_LIST_CHANGED`                     | The shopping list changed since the `expectedVersion` the edit was made to                                 |
| 409    | `SHOPPING_LIST_ALREADY_ASSIGNED`            | The user is already assigned to the shopping list                                                          |
| 409    | `SHOPPING_LIST_FULL`                        | The shopping list already has 200 items                                                                    |
| 409    | `SHOPPING_LIST_CURRENCY_LOCKED`             | The shopping list's currency can't change once its items have prices                                       |
| 409    | `LAST_ADMIN`                                | The last global `ADMIN` can't be given another role                                                        |
| 409    | `CATEGORY_NAME_TAKEN`                       | A shopping category with this name already exists                                                          |
| 409    | `PRODUCT_NAME_TAKEN`                        | A product with this name already exists (among the `SYSTEM` products, or among yours)                      |
| 409    | `CATEGORY_ORDER_CHANGED`                    | A shopping category was added or deleted since the order was loaded                                        |
| 422    | `VALIDATION_FAILED`                         | Invalid body or query parameters; see `details`                                                            |
| 422    | `PASSWORD_TOO_COMMON`                       | A new password is a common password with digits and symbols added (see [auth.md](auth.md#password-policy)) |
| 422    | `PASSWORD_BREACHED`                         | A new password appears in a known data breach (see [auth.md](auth.md#password-policy))                     |
| 429    | `TOO_MANY_REQUESTS`                         | Over the rate limit                                                                                        |
| 500    | `INTERNAL_ERROR`                            | Anything unexpected; the details are only logged                                                           |
| 503    | `EMAIL_SEND_FAILED`                         | The mail server didn't take the email with a code; a registration then creates nothing                     |

## How codes are defined

`src/errors.ts` holds the codes as string unions, one per status class, and the error classes that carry them:

| Union                         | Status | Thrown as                                                                                                          |
| ----------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------ |
| `AuthErrorCode`               | 401    | `AuthError`                                                                                                        |
| `ForbiddenErrorCode`          | 403    | `ForbiddenError`                                                                                                   |
| `NotFoundErrorCode`           | 404    | `NotFoundError`                                                                                                    |
| `ConflictErrorCode`           | 409    | `ConflictError`                                                                                                    |
| `UnprocessableErrorCode`      | 422    | `UnprocessableError`: rules that need more than the field itself, so that clients can word them                    |
| `ServiceUnavailableErrorCode` | 503    | `ServiceUnavailableError`                                                                                          |
| `HandlerErrorCode`            | varies | Not thrown: `errorHandler` and the rate limiter send these for validation, Prisma, malformed and unexpected errors |

`ErrorCode` is the union of all seven.

Each class takes `(code, message)`, and its `code` parameter only accepts its own union, so a 403 can't be thrown with a 404's code:

```ts
throw new ForbiddenError('INCORRECT_PASSWORD', 'Incorrect password');
throw new NotFoundError('USER_NOT_FOUND', 'User not found');
```

`errorHandler` sends every body through a `send(res, status, body: ErrorResponse)` helper, and the rate limiter's body is checked with `satisfies ErrorResponse`, so every body the API sends has a known code, or the build fails.

| What                                                          | Status                | Code                                                                              |
| ------------------------------------------------------------- | --------------------- | --------------------------------------------------------------------------------- |
| tsoa's `ValidateError`                                        | 422                   | `VALIDATION_FAILED`                                                               |
| Prisma P2000 / P2002 / P2003 / P2025                          | 400 / 409 / 400 / 404 | `VALUE_TOO_LONG` / `DUPLICATE_VALUE` / `REFERENCE_MISSING` / `RESOURCE_NOT_FOUND` |
| Express's exposable errors (malformed JSON, a body too large) | their own             | `BAD_REQUEST`                                                                     |
| Over a rate limit                                             | 429                   | `TOO_MANY_REQUESTS`                                                               |
| Anything unexpected                                           | 500                   | `INTERNAL_ERROR`                                                                  |

The checks that throw tsoa's `ValidateError` by hand (`utils/username.ts`, `utils/password.ts`, `utils/email.ts`) keep tsoa's shape, so they too become `VALIDATION_FAILED` with `details`. A rule whose message clients should word themselves, such as the common-password and breach checks of a new password, throws an `UnprocessableError` with a code of its own instead: `details` carry English messages only.

## In the spec and the PWA's types

Controllers document their errors as `@Response<ErrorResponse>(status, description)`, which puts `ErrorResponse`, `FieldError` and the code unions into `src/docs/swagger.json` and from there into `generated/api.ts`. The PWA copies that file (`npm run types:sync` there) and gets `ErrorCode` as a plain string union.

`types:generate` runs swagger-typescript-api with `--enum-style=union`. Without it, the codes would come out as a TypeScript `enum`, and the PWA couldn't compare `error.code === 'USERNAME_TAKEN'` or key a record by the codes. The same option turns the generated client's `ContentType` enum into a union of the same strings. Nothing uses that client's `ContentType`, and its template uses the string values.

## Rules

- **A code is part of the API's contract.** Never rename a code, remove it, or reuse it for another situation. Clients branch on codes and word them in their own language: a code that changes its meaning shows the wrong text.
- **One code per situation, not per message.** Several messages may share a code when clients would treat them alike: `REFRESH_TOKEN_INVALID` covers an invalid, unknown or foreign refresh token. A situation clients must tell apart gets its own code.
- **The message is for people.** It may be reworded freely. It stays a user-facing English sentence, as the style rules say.
- **Interpolated values stay out of the code.** `ROLE_NOT_ASSIGNABLE`'s message names the role (`Only the memo's ADMINs can assign the MOD role`). The code doesn't, and the PWA's text for it names both roles a MOD can't assign.
- **A new code is a breaking change for the PWA's build, on purpose.** Its texts are typed by `ErrorCode`, so after a types sync, `tsc` fails until the new code has a text in every language. Ship the API change first, then the PWA's sync PR with the texts.

## Adding an error

1. Pick or add the code in `src/errors.ts`, in the union of its status. Name it for the situation, in `UPPER_SNAKE_CASE` (`MEMO_EDIT_FORBIDDEN`, not `ERROR_403_EDIT`).
2. Throw it from the service with its message: `throw new ForbiddenError('MEMO_EDIT_FORBIDDEN', "Only the memo's author, ADMINs and MODs can edit it")`.
3. Document it on the controller method: `@Response<ErrorResponse>(403, '…')`.
4. Add a row to the table in [The codes](#the-codes).
5. Test it (see below).
6. Regenerate and commit the spec, routes and types: `npm run tsoa:spec && npm run tsoa:routes && npm run types:generate`.
7. After the merge, in memotag-pwa: `npm run types:sync` and texts for the code in both catalogs (`apiErrors.<CODE>` in `src/i18n/locales/{en,pl}/translation.json`; see its [docs/i18n.md](https://github.com/lucasdee/memotag-pwa/blob/main/docs/i18n.md#show-an-api-error)).

## Testing

- **Service tests:** `rejects.toThrow(new ForbiddenError('INCORRECT_PASSWORD', 'Incorrect password'))`. Vitest 5 compares a thrown error's own properties too, so this checks the code as well as the message.
- **HTTP tests:** compare the whole body, `expect(res.body).toEqual({ code: 'INCORRECT_PASSWORD', message: 'Incorrect password' })`. For a 422, check `res.body.code` is `VALIDATION_FAILED` along with the `details` you expect.
- **`errorHandler` tests** (`src/__test__/middlewares/errorHandler.test.ts`) cover each branch's code, including the Prisma and Express ones.

## Findings

What we ran into while adding the codes, and why things are the way they are:

- **No codes on 422 details.** tsoa's `FieldErrors` has a path and an English message per field, and no rule identifier. Adding codes would mean replacing tsoa's validation messages wholesale, so the owner decided the PWA shows them as they come.
- **`ErrorResponse` and `FieldError` are interfaces**, unlike the other DTOs, which are classes with `@Example` decorators. Nothing constructs them at runtime: they only describe bodies for the spec and type-check `errorHandler`. As classes, the file was never loaded at runtime and showed up at 0% in the coverage report. Their examples are JSDoc `@example` tags, which tsoa reads the same way.
- **Vitest 5's `toThrow(errorInstance)` compares the error's own properties**, `code` included, not just the message. That made updating the service tests worthwhile: they now assert the codes.
- **`--enum-style=union`** (see above) also turned the generated client's `ContentType` enum into a union, in the same diff that added the codes. It's harmless, and noted here so nobody reverts the option to get the enum back.
- **Email conflicts are `DUPLICATE_VALUE`.** Registration checks the username before saving (`USERNAME_TAKEN`); an email already registered is caught by the database's unique constraint (Prisma P2002), which `errorHandler` reports generically. The PWA treats any other 409 on register as the email's.
- **`BAD_REQUEST` covers several statuses.** Express's exposable errors keep their own status (400 for malformed JSON, 413 for a body too large), and the code says the request itself was malformed.
