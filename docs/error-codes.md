# Error codes

Every error response of the API carries a stable `code` next to its English `message`. This document explains why, how the codes are defined and typed, how to add one, and what we learned building it. The list of codes, with their statuses and meanings, is in the README's [Errors](../README.md#errors) section.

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

A 422 adds `details`, the invalid fields keyed like `body.title`, as tsoa reports them:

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

## How codes are defined

`src/errors.ts` holds the codes as string unions, one per status class, and the error classes that carry them:

| Union                | Status | Thrown as                                                                                                          |
| -------------------- | ------ | ------------------------------------------------------------------------------------------------------------------ |
| `AuthErrorCode`      | 401    | `AuthError`                                                                                                        |
| `ForbiddenErrorCode` | 403    | `ForbiddenError`                                                                                                   |
| `NotFoundErrorCode`  | 404    | `NotFoundError`                                                                                                    |
| `ConflictErrorCode`  | 409    | `ConflictError`                                                                                                    |
| `HandlerErrorCode`   | varies | Not thrown: `errorHandler` and the rate limiter send these for validation, Prisma, malformed and unexpected errors |

`ErrorCode` is the union of all five.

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

The checks that throw tsoa's `ValidateError` by hand (`utils/username.ts`, `utils/password.ts`, `utils/email.ts`) keep tsoa's shape, so they too become `VALIDATION_FAILED` with `details`.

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
4. Add a row to the README's Errors table.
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
