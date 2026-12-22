/* tslint:disable */
/* eslint-disable */
// WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
import type { TsoaRoute } from '@tsoa/runtime';
import { fetchMiddlewares, failureToReport, isAnonymousFallback } from '@tsoa/runtime';
import { ExpressTemplateService } from '@tsoa/runtime/express';
// WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
import { UserController } from './../controllers/user.controller';
// WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
import { TagsController } from './../controllers/tag.controller';
// WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
import { ShoppingListItemsController } from './../controllers/shoppingListItem.controller';
// WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
import { ShoppingListsController } from './../controllers/shoppingList.controller';
// WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
import { ShoppingCategoriesController } from './../controllers/shoppingCategory.controller';
// WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
import { SettingsController } from './../controllers/settings.controller';
// WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
import { ProductsController } from './../controllers/product.controller';
// WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
import { MemosController } from './../controllers/memo.controller';
// WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
import { AuthController } from './../controllers/auth.controller';
import { expressAuthentication } from './../middlewares/tsoaAuth';
// @ts-ignore - no great way to install types from subpackage
import type { Request as ExRequest, Response as ExResponse, RequestHandler, Router } from 'express';

const expressAuthenticationRecasted = expressAuthentication as (req: ExRequest, securityName: string, scopes?: string[], res?: ExResponse) => Promise<any>;


// WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa

const models: TsoaRoute.Models = {
    "UserSummary": {
        "dataType": "refObject",
        "properties": {
            "uuid": {"dataType":"string","required":true},
            "username": {"dataType":"string","required":true},
            "displayName": {"dataType":"union","subSchemas":[{"dataType":"string"},{"dataType":"enum","enums":[null]}]},
        },
        "additionalProperties": false,
    },
    // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
    "UserWithRole": {
        "dataType": "refObject",
        "properties": {
            "uuid": {"dataType":"string","required":true},
            "username": {"dataType":"string","required":true},
            "displayName": {"dataType":"union","subSchemas":[{"dataType":"string"},{"dataType":"enum","enums":[null]}]},
            "role": {"dataType":"union","subSchemas":[{"dataType":"enum","enums":["USER"]},{"dataType":"enum","enums":["MOD"]},{"dataType":"enum","enums":["ADMIN"]}],"required":true},
        },
        "additionalProperties": false,
    },
    // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
    "AuthErrorCode": {
        "dataType": "refAlias",
        "type": {"dataType":"union","subSchemas":[{"dataType":"enum","enums":["TOKEN_MISSING"]},{"dataType":"enum","enums":["TOKEN_INVALID"]},{"dataType":"enum","enums":["REFRESH_TOKEN_MISSING"]},{"dataType":"enum","enums":["REFRESH_TOKEN_INVALID"]},{"dataType":"enum","enums":["REFRESH_TOKEN_REUSED"]},{"dataType":"enum","enums":["REFRESH_TOKEN_EXPIRED"]},{"dataType":"enum","enums":["INVALID_CREDENTIALS"]}],"validators":{}},
    },
    // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
    "ForbiddenErrorCode": {
        "dataType": "refAlias",
        "type": {"dataType":"union","subSchemas":[{"dataType":"enum","enums":["REGISTRATION_CLOSED"]},{"dataType":"enum","enums":["EMAIL_NOT_VERIFIED"]},{"dataType":"enum","enums":["VERIFICATION_CODE_INVALID"]},{"dataType":"enum","enums":["VERIFICATION_CODE_EXPIRED"]},{"dataType":"enum","enums":["INCORRECT_PASSWORD"]},{"dataType":"enum","enums":["SETTINGS_ADMIN_ONLY"]},{"dataType":"enum","enums":["TOKENS_ADMIN_ONLY"]},{"dataType":"enum","enums":["ROLES_ADMIN_ONLY"]},{"dataType":"enum","enums":["CATALOG_MOD_ONLY"]},{"dataType":"enum","enums":["MEMO_NO_ACCESS"]},{"dataType":"enum","enums":["MEMO_EDIT_FORBIDDEN"]},{"dataType":"enum","enums":["MEMO_DELETE_FORBIDDEN"]},{"dataType":"enum","enums":["MEMO_ASSIGN_FORBIDDEN"]},{"dataType":"enum","enums":["ROLE_NOT_ASSIGNABLE"]},{"dataType":"enum","enums":["AUTHOR_NOT_REMOVABLE"]},{"dataType":"enum","enums":["ASSIGNMENT_REMOVE_FORBIDDEN"]},{"dataType":"enum","enums":["SHOPPING_LIST_NO_ACCESS"]},{"dataType":"enum","enums":["SHOPPING_LIST_EDIT_FORBIDDEN"]},{"dataType":"enum","enums":["SHOPPING_LIST_DELETE_FORBIDDEN"]},{"dataType":"enum","enums":["SHOPPING_LIST_ASSIGN_FORBIDDEN"]},{"dataType":"enum","enums":["SHOPPING_LIST_ROLE_NOT_ASSIGNABLE"]},{"dataType":"enum","enums":["SHOPPING_LIST_AUTHOR_NOT_REMOVABLE"]},{"dataType":"enum","enums":["SHOPPING_LIST_ASSIGNMENT_REMOVE_FORBIDDEN"]}],"validators":{}},
    },
    // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
    "NotFoundErrorCode": {
        "dataType": "refAlias",
        "type": {"dataType":"union","subSchemas":[{"dataType":"enum","enums":["ROUTE_NOT_FOUND"]},{"dataType":"enum","enums":["USER_NOT_FOUND"]},{"dataType":"enum","enums":["NOT_ASSIGNED"]},{"dataType":"enum","enums":["CATEGORY_NOT_FOUND"]},{"dataType":"enum","enums":["PRODUCT_NOT_FOUND"]},{"dataType":"enum","enums":["SHOPPING_LIST_NOT_ASSIGNED"]},{"dataType":"enum","enums":["SHOPPING_LIST_ITEM_NOT_FOUND"]}],"validators":{}},
    },
    // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
    "ConflictErrorCode": {
        "dataType": "refAlias",
        "type": {"dataType":"union","subSchemas":[{"dataType":"enum","enums":["USERNAME_TAKEN"]},{"dataType":"enum","enums":["MEMO_CHANGED"]},{"dataType":"enum","enums":["ALREADY_ASSIGNED"]},{"dataType":"enum","enums":["LAST_ADMIN"]},{"dataType":"enum","enums":["CATEGORY_NAME_TAKEN"]},{"dataType":"enum","enums":["PRODUCT_NAME_TAKEN"]},{"dataType":"enum","enums":["CATEGORY_ORDER_CHANGED"]},{"dataType":"enum","enums":["SHOPPING_LIST_CHANGED"]},{"dataType":"enum","enums":["SHOPPING_LIST_ALREADY_ASSIGNED"]},{"dataType":"enum","enums":["SHOPPING_LIST_FULL"]},{"dataType":"enum","enums":["SHOPPING_LIST_CURRENCY_LOCKED"]}],"validators":{}},
    },
    // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
    "UnprocessableErrorCode": {
        "dataType": "refAlias",
        "type": {"dataType":"union","subSchemas":[{"dataType":"enum","enums":["PASSWORD_TOO_COMMON"]},{"dataType":"enum","enums":["PASSWORD_BREACHED"]}],"validators":{}},
    },
    // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
    "ServiceUnavailableErrorCode": {
        "dataType": "refAlias",
        "type": {"dataType":"enum","enums":["EMAIL_SEND_FAILED"],"validators":{}},
    },
    // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
    "HandlerErrorCode": {
        "dataType": "refAlias",
        "type": {"dataType":"union","subSchemas":[{"dataType":"enum","enums":["VALIDATION_FAILED"]},{"dataType":"enum","enums":["VALUE_TOO_LONG"]},{"dataType":"enum","enums":["DUPLICATE_VALUE"]},{"dataType":"enum","enums":["REFERENCE_MISSING"]},{"dataType":"enum","enums":["RESOURCE_NOT_FOUND"]},{"dataType":"enum","enums":["BAD_REQUEST"]},{"dataType":"enum","enums":["TOO_MANY_REQUESTS"]},{"dataType":"enum","enums":["INTERNAL_ERROR"]}],"validators":{}},
    },
    // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
    "ErrorCode": {
        "dataType": "refAlias",
        "type": {"dataType":"union","subSchemas":[{"ref":"AuthErrorCode"},{"ref":"ForbiddenErrorCode"},{"ref":"NotFoundErrorCode"},{"ref":"ConflictErrorCode"},{"ref":"UnprocessableErrorCode"},{"ref":"ServiceUnavailableErrorCode"},{"ref":"HandlerErrorCode"}],"validators":{}},
    },
    // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
    "FieldError": {
        "dataType": "refObject",
        "properties": {
            "message": {"dataType":"string","required":true},
            "value": {"dataType":"any"},
        },
        "additionalProperties": false,
    },
    // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
    "Record_string.FieldError_": {
        "dataType": "refAlias",
        "type": {"dataType":"nestedObjectLiteral","nestedProperties":{},"additionalProperties":{"ref":"FieldError"},"validators":{}},
    },
    // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
    "ErrorResponse": {
        "dataType": "refObject",
        "properties": {
            "code": {"ref":"ErrorCode","required":true},
            "message": {"dataType":"string","required":true},
            "details": {"ref":"Record_string.FieldError_"},
        },
        "additionalProperties": false,
    },
    // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
    "UserRoleUpdateRequest": {
        "dataType": "refObject",
        "properties": {
            "role": {"dataType":"union","subSchemas":[{"dataType":"enum","enums":["USER"]},{"dataType":"enum","enums":["MOD"]},{"dataType":"enum","enums":["ADMIN"]}],"required":true},
        },
        "additionalProperties": false,
    },
    // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
    "User": {
        "dataType": "refObject",
        "properties": {
            "uuid": {"dataType":"string","required":true},
            "username": {"dataType":"string","required":true},
            "email": {"dataType":"string","required":true},
            "displayName": {"dataType":"union","subSchemas":[{"dataType":"string"},{"dataType":"enum","enums":[null]}]},
            "role": {"dataType":"union","subSchemas":[{"dataType":"enum","enums":["USER"]},{"dataType":"enum","enums":["MOD"]},{"dataType":"enum","enums":["ADMIN"]}],"required":true},
            "currency": {"dataType":"string","required":true},
            "createdAt": {"dataType":"datetime","required":true},
        },
        "additionalProperties": false,
    },
    // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
    "MemoSummary": {
        "dataType": "refObject",
        "properties": {
            "uuid": {"dataType":"string","required":true},
            "title": {"dataType":"string","required":true},
            "updatedAt": {"dataType":"datetime","required":true},
        },
        "additionalProperties": false,
    },
    // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
    "ShoppingListSummary": {
        "dataType": "refObject",
        "properties": {
            "uuid": {"dataType":"string","required":true},
            "title": {"dataType":"string","required":true},
            "itemCount": {"dataType":"double","required":true},
            "checkedCount": {"dataType":"double","required":true},
            "completed": {"dataType":"boolean","required":true},
        },
        "additionalProperties": false,
    },
    // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
    "Overview": {
        "dataType": "refObject",
        "properties": {
            "memoCount": {"dataType":"double","required":true},
            "shoppingListCount": {"dataType":"double","required":true},
            "recentMemos": {"dataType":"array","array":{"dataType":"refObject","ref":"MemoSummary"},"required":true},
            "recentShoppingLists": {"dataType":"array","array":{"dataType":"refObject","ref":"ShoppingListSummary"},"required":true},
        },
        "additionalProperties": false,
    },
    // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
    "UserUpdateRequest": {
        "dataType": "refObject",
        "properties": {
            "displayName": {"dataType":"union","subSchemas":[{"dataType":"string"},{"dataType":"enum","enums":[null]}],"validators":{"isString":{"errorMsg":"Please provide a valid display name"},"maxLength":{"errorMsg":"Please provide a display name that is at most 64 characters long","value":64}}},
            "currency": {"dataType":"string","validators":{"pattern":{"value":"^[A-Z]{3}$","errorMsg":"Please provide a currency as a three-letter ISO 4217 code, such as PLN"}}},
        },
        "additionalProperties": false,
    },
    // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
    "DeleteAccountRequest": {
        "dataType": "refObject",
        "properties": {
            "password": {"dataType":"string","required":true,"validators":{"isString":{"errorMsg":"Please provide a valid password"},"minLength":{"errorMsg":"Please provide a password that is at least 1 character long","value":1},"maxLength":{"errorMsg":"Please provide a password that is at most 72 characters long","value":72}}},
        },
        "additionalProperties": false,
    },
    // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
    "TagCount": {
        "dataType": "refObject",
        "properties": {
            "name": {"dataType":"string","required":true},
            "memoCount": {"dataType":"double","required":true},
        },
        "additionalProperties": false,
    },
    // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
    "ShoppingListTagCount": {
        "dataType": "refObject",
        "properties": {
            "name": {"dataType":"string","required":true},
            "listCount": {"dataType":"double","required":true},
        },
        "additionalProperties": false,
    },
    // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
    "ItemUnit": {
        "dataType": "refAlias",
        "type": {"dataType":"union","subSchemas":[{"dataType":"enum","enums":["PIECE"]},{"dataType":"enum","enums":["KG"]},{"dataType":"enum","enums":["L"]},{"dataType":"enum","enums":["PACK"]},{"dataType":"enum","enums":["M"]}],"validators":{}},
    },
    // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
    "ShoppingListItem": {
        "dataType": "refObject",
        "properties": {
            "uuid": {"dataType":"string","required":true},
            "name": {"dataType":"string","required":true},
            "description": {"dataType":"union","subSchemas":[{"dataType":"string"},{"dataType":"enum","enums":[null]}],"required":true},
            "variant": {"dataType":"union","subSchemas":[{"dataType":"string"},{"dataType":"enum","enums":[null]}],"required":true},
            "quantity": {"dataType":"double","required":true},
            "unit": {"ref":"ItemUnit","required":true},
            "unitPriceMinor": {"dataType":"union","subSchemas":[{"dataType":"double"},{"dataType":"enum","enums":[null]}],"required":true},
            "categoryUuid": {"dataType":"union","subSchemas":[{"dataType":"string"},{"dataType":"enum","enums":[null]}],"required":true},
            "productUuid": {"dataType":"union","subSchemas":[{"dataType":"string"},{"dataType":"enum","enums":[null]}],"required":true},
            "source": {"dataType":"union","subSchemas":[{"dataType":"enum","enums":["SYSTEM"]},{"dataType":"enum","enums":["CUSTOM"]},{"dataType":"enum","enums":[null]}],"required":true},
            "checked": {"dataType":"boolean","required":true},
            "checkedAt": {"dataType":"union","subSchemas":[{"dataType":"datetime"},{"dataType":"enum","enums":[null]}],"required":true},
            "checkedByUuid": {"dataType":"union","subSchemas":[{"dataType":"string"},{"dataType":"enum","enums":[null]}],"required":true},
            "checkedByUsername": {"dataType":"union","subSchemas":[{"dataType":"string"},{"dataType":"enum","enums":[null]}],"required":true},
            "checkedByDisplayName": {"dataType":"union","subSchemas":[{"dataType":"string"},{"dataType":"enum","enums":[null]}],"required":true},
            "createdAt": {"dataType":"datetime","required":true},
        },
        "additionalProperties": false,
    },
    // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
    "ShoppingListItemCreateRequest": {
        "dataType": "refObject",
        "properties": {
            "name": {"dataType":"string","required":true,"validators":{"isString":{"errorMsg":"Please provide a valid name"},"minLength":{"errorMsg":"Please provide a name that is at least 1 character long","value":1},"maxLength":{"errorMsg":"Please provide a name that is at most 64 characters long","value":64}}},
            "description": {"dataType":"string","validators":{"isString":{"errorMsg":"Please provide a valid description"},"maxLength":{"errorMsg":"Please provide a description that is at most 256 characters long","value":256}}},
            "variant": {"dataType":"string","validators":{"isString":{"errorMsg":"Please provide a valid variant"},"maxLength":{"errorMsg":"Please provide a variant that is at most 32 characters long","value":32}}},
            "quantity": {"dataType":"float","validators":{"isFloat":{"errorMsg":"Please provide the quantity as a number"},"minimum":{"errorMsg":"Please provide a quantity of at least 0.01","value":0.01},"maximum":{"errorMsg":"Please provide a quantity of at most 9999.99","value":9999.99}}},
            "unit": {"ref":"ItemUnit"},
            "unitPriceMinor": {"dataType":"integer","validators":{"isInt":{"errorMsg":"Please provide the price as a whole number of the currency's minor unit"},"minimum":{"errorMsg":"Please provide a price of at least 0","value":0},"maximum":{"errorMsg":"Please provide a price of at most 999999999","value":999999999}}},
            "categoryUuid": {"dataType":"string"},
            "productUuid": {"dataType":"string"},
        },
        "additionalProperties": false,
    },
    // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
    "ShoppingListItemUpdateRequest": {
        "dataType": "refObject",
        "properties": {
            "name": {"dataType":"string","validators":{"isString":{"errorMsg":"Please provide a valid name"},"minLength":{"errorMsg":"Please provide a name that is at least 1 character long","value":1},"maxLength":{"errorMsg":"Please provide a name that is at most 64 characters long","value":64}}},
            "description": {"dataType":"union","subSchemas":[{"dataType":"string"},{"dataType":"enum","enums":[null]}],"validators":{"isString":{"errorMsg":"Please provide a valid description"},"maxLength":{"errorMsg":"Please provide a description that is at most 256 characters long","value":256}}},
            "variant": {"dataType":"union","subSchemas":[{"dataType":"string"},{"dataType":"enum","enums":[null]}],"validators":{"isString":{"errorMsg":"Please provide a valid variant"},"maxLength":{"errorMsg":"Please provide a variant that is at most 32 characters long","value":32}}},
            "quantity": {"dataType":"float","validators":{"isFloat":{"errorMsg":"Please provide the quantity as a number"},"minimum":{"errorMsg":"Please provide a quantity of at least 0.01","value":0.01},"maximum":{"errorMsg":"Please provide a quantity of at most 9999.99","value":9999.99}}},
            "unit": {"ref":"ItemUnit"},
            "unitPriceMinor": {"dataType":"union","subSchemas":[{"dataType":"integer"},{"dataType":"enum","enums":[null]}],"validators":{"isInt":{"errorMsg":"Please provide the price as a whole number of the currency's minor unit"},"minimum":{"errorMsg":"Please provide a price of at least 0","value":0},"maximum":{"errorMsg":"Please provide a price of at most 999999999","value":999999999}}},
            "categoryUuid": {"dataType":"union","subSchemas":[{"dataType":"string"},{"dataType":"enum","enums":[null]}]},
        },
        "additionalProperties": false,
    },
    // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
    "ShoppingListItemCheckRequest": {
        "dataType": "refObject",
        "properties": {
            "checked": {"dataType":"boolean","required":true,"validators":{"isBoolean":{"errorMsg":"Please provide true or false for whether the item is checked"}}},
        },
        "additionalProperties": false,
    },
    // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
    "ShoppingList": {
        "dataType": "refObject",
        "properties": {
            "uuid": {"dataType":"string","required":true},
            "title": {"dataType":"string","required":true},
            "description": {"dataType":"string","required":true},
            "authorUuid": {"dataType":"string","required":true},
            "authorUsername": {"dataType":"string","required":true},
            "authorDisplayName": {"dataType":"union","subSchemas":[{"dataType":"string"},{"dataType":"enum","enums":[null]}],"required":true},
            "createdAt": {"dataType":"datetime","required":true},
            "updatedAt": {"dataType":"datetime","required":true},
            "updatedByUuid": {"dataType":"union","subSchemas":[{"dataType":"string"},{"dataType":"enum","enums":[null]}],"required":true},
            "updatedByUsername": {"dataType":"union","subSchemas":[{"dataType":"string"},{"dataType":"enum","enums":[null]}],"required":true},
            "updatedByDisplayName": {"dataType":"union","subSchemas":[{"dataType":"string"},{"dataType":"enum","enums":[null]}],"required":true},
            "version": {"dataType":"double","required":true},
            "tags": {"dataType":"array","array":{"dataType":"string"},"required":true},
            "itemCount": {"dataType":"double","required":true},
            "checkedCount": {"dataType":"double","required":true},
            "completed": {"dataType":"boolean","required":true},
            "totalMinor": {"dataType":"union","subSchemas":[{"dataType":"double"},{"dataType":"enum","enums":[null]}],"required":true},
            "currency": {"dataType":"string","required":true},
        },
        "additionalProperties": false,
    },
    // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
    "ShoppingListOnUser": {
        "dataType": "refObject",
        "properties": {
            "listUuid": {"dataType":"string","required":true},
            "userUuid": {"dataType":"string","required":true},
            "assignedByUuid": {"dataType":"string","required":true},
            "assignedAt": {"dataType":"datetime","required":true},
            "role": {"dataType":"union","subSchemas":[{"dataType":"enum","enums":["USER"]},{"dataType":"enum","enums":["MOD"]},{"dataType":"enum","enums":["ADMIN"]}],"required":true},
            "list": {"ref":"ShoppingList"},
        },
        "additionalProperties": false,
    },
    // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
    "ShoppingListPage": {
        "dataType": "refObject",
        "properties": {
            "items": {"dataType":"array","array":{"dataType":"refObject","ref":"ShoppingListOnUser"},"required":true},
            "nextCursor": {"dataType":"union","subSchemas":[{"dataType":"string"},{"dataType":"enum","enums":[null]}],"required":true},
        },
        "additionalProperties": false,
    },
    // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
    "TagName": {
        "dataType": "refAlias",
        "type": {"dataType":"string","validators":{"pattern":{"value":"^[A-Za-z0-9][A-Za-z0-9_-]{0,31}$","errorMsg":"Tags may only contain letters, digits, \"-\" and \"_\", start with a letter or digit, and be at most 32 characters long"}}},
    },
    // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
    "ShoppingListCreateRequest": {
        "dataType": "refObject",
        "properties": {
            "title": {"dataType":"string","required":true,"validators":{"isString":{"errorMsg":"Please provide a valid title"},"minLength":{"errorMsg":"Please provide a title that is at least 3 characters long","value":3},"maxLength":{"errorMsg":"Please provide a title that is at most 128 characters long","value":128}}},
            "description": {"dataType":"string","validators":{"isString":{"errorMsg":"Please provide a valid description"},"maxLength":{"errorMsg":"Please provide a description that is at most 21845 characters long","value":21845}}},
            "tags": {"dataType":"array","array":{"dataType":"refAlias","ref":"TagName"},"validators":{"maxItems":{"errorMsg":"Please provide at most 10 tags","value":10}}},
        },
        "additionalProperties": false,
    },
    // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
    "ShoppingListAssignment": {
        "dataType": "refObject",
        "properties": {
            "userUuid": {"dataType":"string","required":true},
            "username": {"dataType":"string","required":true},
            "displayName": {"dataType":"union","subSchemas":[{"dataType":"string"},{"dataType":"enum","enums":[null]}],"required":true},
            "role": {"dataType":"union","subSchemas":[{"dataType":"enum","enums":["USER"]},{"dataType":"enum","enums":["MOD"]},{"dataType":"enum","enums":["ADMIN"]}],"required":true},
            "assignedAt": {"dataType":"datetime","required":true},
            "assignedByUuid": {"dataType":"string","required":true},
            "assignedByUsername": {"dataType":"string","required":true},
            "assignedByDisplayName": {"dataType":"union","subSchemas":[{"dataType":"string"},{"dataType":"enum","enums":[null]}],"required":true},
        },
        "additionalProperties": false,
    },
    // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
    "ShoppingListUpdateRequest": {
        "dataType": "refObject",
        "properties": {
            "title": {"dataType":"string","validators":{"isString":{"errorMsg":"Please provide a valid title"},"minLength":{"errorMsg":"Please provide a title that is at least 3 characters long","value":3},"maxLength":{"errorMsg":"Please provide a title that is at most 128 characters long","value":128}}},
            "description": {"dataType":"string","validators":{"isString":{"errorMsg":"Please provide a valid description"},"maxLength":{"errorMsg":"Please provide a description that is at most 21845 characters long","value":21845}}},
            "tags": {"dataType":"array","array":{"dataType":"refAlias","ref":"TagName"},"validators":{"maxItems":{"errorMsg":"Please provide at most 10 tags","value":10}}},
            "expectedVersion": {"dataType":"integer","validators":{"isInt":{"errorMsg":"Please provide the list's version as a whole number"},"minimum":{"errorMsg":"Please provide the list's version as a whole number of at least 1","value":1}}},
        },
        "additionalProperties": false,
    },
    // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
    "ShoppingListCurrencyRequest": {
        "dataType": "refObject",
        "properties": {
            "currency": {"dataType":"string","required":true,"validators":{"pattern":{"value":"^[A-Z]{3}$","errorMsg":"Please provide a currency as a three-letter ISO 4217 code, such as PLN"}}},
        },
        "additionalProperties": false,
    },
    // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
    "ShoppingListOnUserCreateRequest": {
        "dataType": "refObject",
        "properties": {
            "listUuid": {"dataType":"string","required":true,"validators":{"isString":{"errorMsg":"Please provide a valid shopping list UUID"},"pattern":{"value":"^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$","errorMsg":"Please provide a valid shopping list UUID"}}},
            "userUuid": {"dataType":"string","required":true,"validators":{"isString":{"errorMsg":"Please provide a valid user UUID"},"pattern":{"value":"^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$","errorMsg":"Please provide a valid user UUID"}}},
            "role": {"dataType":"union","subSchemas":[{"dataType":"enum","enums":["USER"]},{"dataType":"enum","enums":["MOD"]},{"dataType":"enum","enums":["ADMIN"]}]},
        },
        "additionalProperties": false,
    },
    // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
    "CategoryIcon": {
        "dataType": "refAlias",
        "type": {"dataType":"union","subSchemas":[{"dataType":"enum","enums":["FRUIT"]},{"dataType":"enum","enums":["VEGETABLES"]},{"dataType":"enum","enums":["BREAD"]},{"dataType":"enum","enums":["DAIRY"]},{"dataType":"enum","enums":["MEAT"]},{"dataType":"enum","enums":["COLD_CUTS"]},{"dataType":"enum","enums":["FISH_SEAFOOD"]},{"dataType":"enum","enums":["FROZEN"]},{"dataType":"enum","enums":["PASTA_RICE_GRAINS"]},{"dataType":"enum","enums":["BAKING"]},{"dataType":"enum","enums":["CANNED_PRESERVES"]},{"dataType":"enum","enums":["SPICES"]},{"dataType":"enum","enums":["SAUCES_CONDIMENTS"]},{"dataType":"enum","enums":["OILS_VINEGARS"]},{"dataType":"enum","enums":["SWEETS"]},{"dataType":"enum","enums":["SALTY_SNACKS"]},{"dataType":"enum","enums":["COFFEE_TEA"]},{"dataType":"enum","enums":["DRINKS"]},{"dataType":"enum","enums":["ALCOHOL"]},{"dataType":"enum","enums":["READY_MEALS"]},{"dataType":"enum","enums":["HOUSEHOLD_CHEMICALS"]},{"dataType":"enum","enums":["COSMETICS_HYGIENE"]},{"dataType":"enum","enums":["PAPER_PRODUCTS"]},{"dataType":"enum","enums":["BABY"]},{"dataType":"enum","enums":["PETS"]},{"dataType":"enum","enums":["ELECTRONICS"]}],"validators":{}},
    },
    // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
    "ShoppingCategory": {
        "dataType": "refObject",
        "properties": {
            "uuid": {"dataType":"string","required":true},
            "name": {"dataType":"string","required":true},
            "icon": {"dataType":"union","subSchemas":[{"ref":"CategoryIcon"},{"dataType":"enum","enums":[null]}],"required":true},
        },
        "additionalProperties": false,
    },
    // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
    "ShoppingCategoryRequest": {
        "dataType": "refObject",
        "properties": {
            "name": {"dataType":"string","required":true,"validators":{"isString":{"errorMsg":"Please provide a valid name"},"minLength":{"errorMsg":"Please provide a name that is at least 1 character long","value":1},"maxLength":{"errorMsg":"Please provide a name that is at most 64 characters long","value":64}}},
            "icon": {"ref":"CategoryIcon"},
        },
        "additionalProperties": false,
    },
    // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
    "ShoppingCategoryOrderRequest": {
        "dataType": "refObject",
        "properties": {
            "uuids": {"dataType":"array","array":{"dataType":"string"},"required":true},
        },
        "additionalProperties": false,
    },
    // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
    "ShoppingCategoryUpdateRequest": {
        "dataType": "refObject",
        "properties": {
            "name": {"dataType":"string","validators":{"isString":{"errorMsg":"Please provide a valid name"},"minLength":{"errorMsg":"Please provide a name that is at least 1 character long","value":1},"maxLength":{"errorMsg":"Please provide a name that is at most 64 characters long","value":64}}},
            "icon": {"dataType":"union","subSchemas":[{"ref":"CategoryIcon"},{"dataType":"enum","enums":[null]}]},
        },
        "additionalProperties": false,
    },
    // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
    "SystemSettings": {
        "dataType": "refObject",
        "properties": {
            "registrationEnabled": {"dataType":"boolean","required":true},
            "emailVerificationRequired": {"dataType":"boolean","required":true},
        },
        "additionalProperties": false,
    },
    // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
    "SystemSettingsUpdateRequest": {
        "dataType": "refObject",
        "properties": {
            "registrationEnabled": {"dataType":"boolean","validators":{"isBoolean":{"errorMsg":"Please provide true or false for whether registration is enabled"}}},
            "emailVerificationRequired": {"dataType":"boolean","validators":{"isBoolean":{"errorMsg":"Please provide true or false for whether email addresses must be confirmed"}}},
        },
        "additionalProperties": false,
    },
    // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
    "Product": {
        "dataType": "refObject",
        "properties": {
            "uuid": {"dataType":"string","required":true},
            "name": {"dataType":"string","required":true},
            "categoryUuid": {"dataType":"union","subSchemas":[{"dataType":"string"},{"dataType":"enum","enums":[null]}],"required":true},
            "unit": {"ref":"ItemUnit","required":true},
            "variants": {"dataType":"array","array":{"dataType":"string"},"required":true},
            "defaultVariant": {"dataType":"union","subSchemas":[{"dataType":"string"},{"dataType":"enum","enums":[null]}],"required":true},
            "source": {"dataType":"union","subSchemas":[{"dataType":"enum","enums":["SYSTEM"]},{"dataType":"enum","enums":["CUSTOM"]}],"required":true},
        },
        "additionalProperties": false,
    },
    // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
    "VariantLabel": {
        "dataType": "refAlias",
        "type": {"dataType":"string","validators":{"isString":{"errorMsg":"Please provide a valid variant"},"minLength":{"errorMsg":"Please provide a variant that is at least 1 character long","value":1},"maxLength":{"errorMsg":"Please provide a variant that is at most 32 characters long","value":32}}},
    },
    // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
    "ProductCreateRequest": {
        "dataType": "refObject",
        "properties": {
            "name": {"dataType":"string","required":true,"validators":{"isString":{"errorMsg":"Please provide a valid name"},"minLength":{"errorMsg":"Please provide a name that is at least 1 character long","value":1},"maxLength":{"errorMsg":"Please provide a name that is at most 64 characters long","value":64}}},
            "categoryUuid": {"dataType":"string"},
            "unit": {"ref":"ItemUnit"},
            "variants": {"dataType":"array","array":{"dataType":"refAlias","ref":"VariantLabel"},"validators":{"maxItems":{"errorMsg":"Please provide at most 20 variants","value":20}}},
            "defaultVariant": {"ref":"VariantLabel"},
            "source": {"dataType":"union","subSchemas":[{"dataType":"enum","enums":["SYSTEM"]},{"dataType":"enum","enums":["CUSTOM"]}],"required":true},
        },
        "additionalProperties": false,
    },
    // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
    "ProductUpdateRequest": {
        "dataType": "refObject",
        "properties": {
            "name": {"dataType":"string","validators":{"isString":{"errorMsg":"Please provide a valid name"},"minLength":{"errorMsg":"Please provide a name that is at least 1 character long","value":1},"maxLength":{"errorMsg":"Please provide a name that is at most 64 characters long","value":64}}},
            "categoryUuid": {"dataType":"union","subSchemas":[{"dataType":"string"},{"dataType":"enum","enums":[null]}]},
            "unit": {"ref":"ItemUnit"},
            "variants": {"dataType":"array","array":{"dataType":"refAlias","ref":"VariantLabel"},"validators":{"maxItems":{"errorMsg":"Please provide at most 20 variants","value":20}}},
            "defaultVariant": {"dataType":"union","subSchemas":[{"ref":"VariantLabel"},{"dataType":"enum","enums":[null]}]},
        },
        "additionalProperties": false,
    },
    // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
    "Memo": {
        "dataType": "refObject",
        "properties": {
            "uuid": {"dataType":"string","required":true},
            "title": {"dataType":"string","required":true},
            "content": {"dataType":"string","required":true},
            "authorUuid": {"dataType":"string","required":true},
            "authorUsername": {"dataType":"string","required":true},
            "authorDisplayName": {"dataType":"union","subSchemas":[{"dataType":"string"},{"dataType":"enum","enums":[null]}],"required":true},
            "createdAt": {"dataType":"datetime","required":true},
            "updatedAt": {"dataType":"datetime","required":true},
            "updatedByUuid": {"dataType":"union","subSchemas":[{"dataType":"string"},{"dataType":"enum","enums":[null]}],"required":true},
            "updatedByUsername": {"dataType":"union","subSchemas":[{"dataType":"string"},{"dataType":"enum","enums":[null]}],"required":true},
            "updatedByDisplayName": {"dataType":"union","subSchemas":[{"dataType":"string"},{"dataType":"enum","enums":[null]}],"required":true},
            "version": {"dataType":"double","required":true},
            "tags": {"dataType":"array","array":{"dataType":"string"},"required":true},
        },
        "additionalProperties": false,
    },
    // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
    "MemoOnUser": {
        "dataType": "refObject",
        "properties": {
            "memoUuid": {"dataType":"string","required":true},
            "userUuid": {"dataType":"string","required":true},
            "assignedByUuid": {"dataType":"string","required":true},
            "assignedAt": {"dataType":"datetime","required":true},
            "role": {"dataType":"union","subSchemas":[{"dataType":"enum","enums":["USER"]},{"dataType":"enum","enums":["MOD"]},{"dataType":"enum","enums":["ADMIN"]}],"required":true},
            "memo": {"ref":"Memo"},
        },
        "additionalProperties": false,
    },
    // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
    "MemoPage": {
        "dataType": "refObject",
        "properties": {
            "items": {"dataType":"array","array":{"dataType":"refObject","ref":"MemoOnUser"},"required":true},
            "nextCursor": {"dataType":"union","subSchemas":[{"dataType":"string"},{"dataType":"enum","enums":[null]}],"required":true},
        },
        "additionalProperties": false,
    },
    // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
    "MemoCreateRequest": {
        "dataType": "refObject",
        "properties": {
            "title": {"dataType":"string","required":true,"validators":{"isString":{"errorMsg":"Please provide a valid title"},"minLength":{"errorMsg":"Please provide a title that is at least 3 characters long","value":3},"maxLength":{"errorMsg":"Please provide a title that is at most 128 characters long","value":128}}},
            "content": {"dataType":"string","required":true,"validators":{"isString":{"errorMsg":"Please provide valid content"},"minLength":{"errorMsg":"Please provide content that is at least 3 characters long","value":3},"maxLength":{"errorMsg":"Please provide content that is at most 21845 characters long","value":21845}}},
            "tags": {"dataType":"array","array":{"dataType":"refAlias","ref":"TagName"},"validators":{"maxItems":{"errorMsg":"Please provide at most 10 tags","value":10}}},
        },
        "additionalProperties": false,
    },
    // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
    "MemoAssignment": {
        "dataType": "refObject",
        "properties": {
            "userUuid": {"dataType":"string","required":true},
            "username": {"dataType":"string","required":true},
            "displayName": {"dataType":"union","subSchemas":[{"dataType":"string"},{"dataType":"enum","enums":[null]}],"required":true},
            "role": {"dataType":"union","subSchemas":[{"dataType":"enum","enums":["USER"]},{"dataType":"enum","enums":["MOD"]},{"dataType":"enum","enums":["ADMIN"]}],"required":true},
            "assignedAt": {"dataType":"datetime","required":true},
            "assignedByUuid": {"dataType":"string","required":true},
            "assignedByUsername": {"dataType":"string","required":true},
            "assignedByDisplayName": {"dataType":"union","subSchemas":[{"dataType":"string"},{"dataType":"enum","enums":[null]}],"required":true},
        },
        "additionalProperties": false,
    },
    // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
    "MemoUpdateRequest": {
        "dataType": "refObject",
        "properties": {
            "title": {"dataType":"string","validators":{"isString":{"errorMsg":"Please provide a valid title"},"minLength":{"errorMsg":"Please provide a title that is at least 3 characters long","value":3},"maxLength":{"errorMsg":"Please provide a title that is at most 128 characters long","value":128}}},
            "content": {"dataType":"string","validators":{"isString":{"errorMsg":"Please provide valid content"},"minLength":{"errorMsg":"Please provide content that is at least 3 characters long","value":3},"maxLength":{"errorMsg":"Please provide content that is at most 21845 characters long","value":21845}}},
            "tags": {"dataType":"array","array":{"dataType":"refAlias","ref":"TagName"},"validators":{"maxItems":{"errorMsg":"Please provide at most 10 tags","value":10}}},
            "expectedVersion": {"dataType":"integer","validators":{"isInt":{"errorMsg":"Please provide the memo's version as a whole number"},"minimum":{"errorMsg":"Please provide the memo's version as a whole number of at least 1","value":1}}},
        },
        "additionalProperties": false,
    },
    // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
    "MemoOnUserCreateRequest": {
        "dataType": "refObject",
        "properties": {
            "memoUuid": {"dataType":"string","required":true,"validators":{"isString":{"errorMsg":"Please provide a valid memo UUID"},"pattern":{"value":"^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$","errorMsg":"Please provide a valid memo UUID"}}},
            "userUuid": {"dataType":"string","required":true,"validators":{"isString":{"errorMsg":"Please provide a valid user UUID"},"pattern":{"value":"^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$","errorMsg":"Please provide a valid user UUID"}}},
            "role": {"dataType":"union","subSchemas":[{"dataType":"enum","enums":["USER"]},{"dataType":"enum","enums":["MOD"]},{"dataType":"enum","enums":["ADMIN"]}]},
        },
        "additionalProperties": false,
    },
    // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
    "EmailLanguage": {
        "dataType": "refAlias",
        "type": {"dataType":"union","subSchemas":[{"dataType":"enum","enums":["en"]},{"dataType":"enum","enums":["pl"]}],"validators":{}},
    },
    // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
    "RegisterRequest": {
        "dataType": "refObject",
        "properties": {
            "username": {"dataType":"string","required":true,"validators":{"isString":{"errorMsg":"Please provide a valid username"},"minLength":{"errorMsg":"Please provide a username that is at least 3 characters long","value":3},"maxLength":{"errorMsg":"Please provide a username that is at most 64 characters long","value":64}}},
            "password": {"dataType":"string","required":true,"validators":{"isString":{"errorMsg":"Please provide a valid password"},"minLength":{"errorMsg":"Please provide a password that is at least 12 characters long","value":12},"maxLength":{"errorMsg":"Please provide a password that is at most 72 characters long","value":72}}},
            "email": {"dataType":"string","required":true,"validators":{"isString":{"errorMsg":"Please provide a valid email address"},"maxLength":{"errorMsg":"Please provide an email address that is at most 128 characters long","value":128},"pattern":{"value":"^(.+)@(.+)\\.(.+)$","errorMsg":"Please provide a valid email address"}}},
            "displayName": {"dataType":"union","subSchemas":[{"dataType":"string"},{"dataType":"enum","enums":[null]}],"validators":{"isString":{"errorMsg":"Please provide a valid display name"},"maxLength":{"errorMsg":"Please provide a display name that is at most 64 characters long","value":64}}},
            "language": {"ref":"EmailLanguage"},
        },
        "additionalProperties": false,
    },
    // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
    "AuthResponse": {
        "dataType": "refObject",
        "properties": {
            "accessToken": {"dataType":"string","required":true},
            "accessTokenExpiresOn": {"dataType":"double","required":true},
            "refreshTokenExpiresOn": {"dataType":"double","required":true},
        },
        "additionalProperties": false,
    },
    // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
    "LoginRequest": {
        "dataType": "refObject",
        "properties": {
            "username": {"dataType":"string","required":true,"validators":{"isString":{"errorMsg":"Please provide a valid username"},"minLength":{"errorMsg":"Please provide a username that is at least 1 character long","value":1},"maxLength":{"errorMsg":"Please provide a username that is at most 64 characters long","value":64}}},
            "password": {"dataType":"string","required":true,"validators":{"isString":{"errorMsg":"Please provide a valid password"},"minLength":{"errorMsg":"Please provide a password that is at least 1 character long","value":1},"maxLength":{"errorMsg":"Please provide a password that is at most 72 characters long","value":72}}},
        },
        "additionalProperties": false,
    },
    // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
    "VerifyEmailRequest": {
        "dataType": "refObject",
        "properties": {
            "username": {"dataType":"string","required":true,"validators":{"isString":{"errorMsg":"Please provide a valid username"},"minLength":{"errorMsg":"Please provide a username that is at least 1 character long","value":1},"maxLength":{"errorMsg":"Please provide a username that is at most 64 characters long","value":64}}},
            "password": {"dataType":"string","required":true,"validators":{"isString":{"errorMsg":"Please provide a valid password"},"minLength":{"errorMsg":"Please provide a password that is at least 1 character long","value":1},"maxLength":{"errorMsg":"Please provide a password that is at most 72 characters long","value":72}}},
            "code": {"dataType":"string","required":true,"validators":{"isString":{"errorMsg":"Please provide the 8-digit code"},"pattern":{"value":"^\\d{8}$","errorMsg":"Please provide the 8-digit code"}}},
        },
        "additionalProperties": false,
    },
    // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
    "ResendVerificationRequest": {
        "dataType": "refObject",
        "properties": {
            "username": {"dataType":"string","required":true,"validators":{"isString":{"errorMsg":"Please provide a valid username"},"minLength":{"errorMsg":"Please provide a username that is at least 1 character long","value":1},"maxLength":{"errorMsg":"Please provide a username that is at most 64 characters long","value":64}}},
            "password": {"dataType":"string","required":true,"validators":{"isString":{"errorMsg":"Please provide a valid password"},"minLength":{"errorMsg":"Please provide a password that is at least 1 character long","value":1},"maxLength":{"errorMsg":"Please provide a password that is at most 72 characters long","value":72}}},
            "language": {"ref":"EmailLanguage"},
        },
        "additionalProperties": false,
    },
    // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
    "ChangePasswordRequest": {
        "dataType": "refObject",
        "properties": {
            "currentPassword": {"dataType":"string","required":true,"validators":{"isString":{"errorMsg":"Please provide a valid password"},"minLength":{"errorMsg":"Please provide a password that is at least 1 character long","value":1},"maxLength":{"errorMsg":"Please provide a password that is at most 72 characters long","value":72}}},
            "newPassword": {"dataType":"string","required":true,"validators":{"isString":{"errorMsg":"Please provide a valid password"},"minLength":{"errorMsg":"Please provide a password that is at least 12 characters long","value":12},"maxLength":{"errorMsg":"Please provide a password that is at most 72 characters long","value":72}}},
            "signOutOtherDevices": {"dataType":"boolean","validators":{"isBoolean":{"errorMsg":"Please provide true or false for whether other devices are signed out"}}},
            "language": {"ref":"EmailLanguage"},
        },
        "additionalProperties": false,
    },
    // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
};
const templateService = new ExpressTemplateService(models, {"noImplicitAdditionalProperties":"throw-on-extras","bodyCoercion":true});

// WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa




export function RegisterRoutes(app: Router) {

    // ###########################################################################################################
    //  NOTE: If you do not see routes for all of your controllers in this file, then you might not have informed tsoa of where to look
    //      Please look into the "controllerPathGlobs" config option described in the readme: https://github.com/lukeautry/tsoa
    // ###########################################################################################################


    
        const argsUserController_searchUsers: Record<string, TsoaRoute.ParameterSchema> = {
                req: {"in":"request","name":"req","required":true,"dataType":"object"},
                search: {"in":"query","name":"search","dataType":"string","validators":{"minLength":{"errorMsg":"Please provide at least 1 character to search for","value":1},"maxLength":{"errorMsg":"Please provide at most 64 characters to search for","value":64}}},
                limit: {"in":"query","name":"limit","dataType":"integer","validators":{"isInt":{"errorMsg":"Please provide a whole number"},"minimum":{"errorMsg":"Please provide a limit of at least 1","value":1},"maximum":{"errorMsg":"Please provide a limit of at most 50","value":50}}},
                offset: {"in":"query","name":"offset","dataType":"integer","validators":{"isInt":{"errorMsg":"Please provide a whole number"},"minimum":{"errorMsg":"Please provide an offset of at least 0","value":0}}},
        };
        app.get('/users',
            authenticateMiddleware([{"jwt":[]}]),
            ...(fetchMiddlewares<RequestHandler>(UserController)),
            ...(fetchMiddlewares<RequestHandler>(UserController.prototype.searchUsers)),

            async function UserController_searchUsers(request: ExRequest, response: ExResponse, next: any) {

            // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa

            let validatedArgs: any[] = [];
            try {
                validatedArgs = templateService.getValidatedArgs({ args: argsUserController_searchUsers, request, response, next });

                const controller = new UserController();

              await templateService.apiHandler({
                methodName: 'searchUsers',
                controller,
                response,
                next,
                validatedArgs,
                successStatus: undefined,
              });
            } catch (err) {
                return next(err);
            }
        });
        // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
        const argsUserController_listUserRoles: Record<string, TsoaRoute.ParameterSchema> = {
                req: {"in":"request","name":"req","required":true,"dataType":"object"},
                search: {"in":"query","name":"search","dataType":"string","validators":{"minLength":{"errorMsg":"Please provide at least 1 character to search for","value":1},"maxLength":{"errorMsg":"Please provide at most 64 characters to search for","value":64}}},
                limit: {"in":"query","name":"limit","dataType":"integer","validators":{"isInt":{"errorMsg":"Please provide a whole number"},"minimum":{"errorMsg":"Please provide a limit of at least 1","value":1},"maximum":{"errorMsg":"Please provide a limit of at most 50","value":50}}},
                offset: {"in":"query","name":"offset","dataType":"integer","validators":{"isInt":{"errorMsg":"Please provide a whole number"},"minimum":{"errorMsg":"Please provide an offset of at least 0","value":0}}},
        };
        app.get('/users/roles',
            authenticateMiddleware([{"jwt":[]}]),
            ...(fetchMiddlewares<RequestHandler>(UserController)),
            ...(fetchMiddlewares<RequestHandler>(UserController.prototype.listUserRoles)),

            async function UserController_listUserRoles(request: ExRequest, response: ExResponse, next: any) {

            // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa

            let validatedArgs: any[] = [];
            try {
                validatedArgs = templateService.getValidatedArgs({ args: argsUserController_listUserRoles, request, response, next });

                const controller = new UserController();

              await templateService.apiHandler({
                methodName: 'listUserRoles',
                controller,
                response,
                next,
                validatedArgs,
                successStatus: undefined,
              });
            } catch (err) {
                return next(err);
            }
        });
        // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
        const argsUserController_setUserRole: Record<string, TsoaRoute.ParameterSchema> = {
                req: {"in":"request","name":"req","required":true,"dataType":"object"},
                userUuid: {"in":"path","name":"userUuid","required":true,"dataType":"string"},
                body: {"in":"body","name":"body","required":true,"ref":"UserRoleUpdateRequest"},
        };
        app.put('/users/:userUuid/role',
            authenticateMiddleware([{"jwt":[]}]),
            ...(fetchMiddlewares<RequestHandler>(UserController)),
            ...(fetchMiddlewares<RequestHandler>(UserController.prototype.setUserRole)),

            async function UserController_setUserRole(request: ExRequest, response: ExResponse, next: any) {

            // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa

            let validatedArgs: any[] = [];
            try {
                validatedArgs = templateService.getValidatedArgs({ args: argsUserController_setUserRole, request, response, next });

                const controller = new UserController();

              await templateService.apiHandler({
                methodName: 'setUserRole',
                controller,
                response,
                next,
                validatedArgs,
                successStatus: undefined,
              });
            } catch (err) {
                return next(err);
            }
        });
        // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
        const argsUserController_getProfile: Record<string, TsoaRoute.ParameterSchema> = {
                req: {"in":"request","name":"req","required":true,"dataType":"object"},
        };
        app.get('/users/me',
            authenticateMiddleware([{"jwt":[]}]),
            ...(fetchMiddlewares<RequestHandler>(UserController)),
            ...(fetchMiddlewares<RequestHandler>(UserController.prototype.getProfile)),

            async function UserController_getProfile(request: ExRequest, response: ExResponse, next: any) {

            // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa

            let validatedArgs: any[] = [];
            try {
                validatedArgs = templateService.getValidatedArgs({ args: argsUserController_getProfile, request, response, next });

                const controller = new UserController();

              await templateService.apiHandler({
                methodName: 'getProfile',
                controller,
                response,
                next,
                validatedArgs,
                successStatus: undefined,
              });
            } catch (err) {
                return next(err);
            }
        });
        // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
        const argsUserController_getOverview: Record<string, TsoaRoute.ParameterSchema> = {
                req: {"in":"request","name":"req","required":true,"dataType":"object"},
        };
        app.get('/users/me/overview',
            authenticateMiddleware([{"jwt":[]}]),
            ...(fetchMiddlewares<RequestHandler>(UserController)),
            ...(fetchMiddlewares<RequestHandler>(UserController.prototype.getOverview)),

            async function UserController_getOverview(request: ExRequest, response: ExResponse, next: any) {

            // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa

            let validatedArgs: any[] = [];
            try {
                validatedArgs = templateService.getValidatedArgs({ args: argsUserController_getOverview, request, response, next });

                const controller = new UserController();

              await templateService.apiHandler({
                methodName: 'getOverview',
                controller,
                response,
                next,
                validatedArgs,
                successStatus: undefined,
              });
            } catch (err) {
                return next(err);
            }
        });
        // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
        const argsUserController_updateProfile: Record<string, TsoaRoute.ParameterSchema> = {
                req: {"in":"request","name":"req","required":true,"dataType":"object"},
                body: {"in":"body","name":"body","required":true,"ref":"UserUpdateRequest"},
        };
        app.patch('/users/me',
            authenticateMiddleware([{"jwt":[]}]),
            ...(fetchMiddlewares<RequestHandler>(UserController)),
            ...(fetchMiddlewares<RequestHandler>(UserController.prototype.updateProfile)),

            async function UserController_updateProfile(request: ExRequest, response: ExResponse, next: any) {

            // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa

            let validatedArgs: any[] = [];
            try {
                validatedArgs = templateService.getValidatedArgs({ args: argsUserController_updateProfile, request, response, next });

                const controller = new UserController();

              await templateService.apiHandler({
                methodName: 'updateProfile',
                controller,
                response,
                next,
                validatedArgs,
                successStatus: undefined,
              });
            } catch (err) {
                return next(err);
            }
        });
        // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
        const argsUserController_deleteAccount: Record<string, TsoaRoute.ParameterSchema> = {
                req: {"in":"request","name":"req","required":true,"dataType":"object"},
                body: {"in":"body","name":"body","required":true,"ref":"DeleteAccountRequest"},
        };
        app.delete('/users/me',
            authenticateMiddleware([{"jwt":[]}]),
            ...(fetchMiddlewares<RequestHandler>(UserController)),
            ...(fetchMiddlewares<RequestHandler>(UserController.prototype.deleteAccount)),

            async function UserController_deleteAccount(request: ExRequest, response: ExResponse, next: any) {

            // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa

            let validatedArgs: any[] = [];
            try {
                validatedArgs = templateService.getValidatedArgs({ args: argsUserController_deleteAccount, request, response, next });

                const controller = new UserController();

              await templateService.apiHandler({
                methodName: 'deleteAccount',
                controller,
                response,
                next,
                validatedArgs,
                successStatus: undefined,
              });
            } catch (err) {
                return next(err);
            }
        });
        // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
        const argsTagsController_listMyTags: Record<string, TsoaRoute.ParameterSchema> = {
                req: {"in":"request","name":"req","required":true,"dataType":"object"},
        };
        app.get('/tags',
            authenticateMiddleware([{"jwt":[]}]),
            ...(fetchMiddlewares<RequestHandler>(TagsController)),
            ...(fetchMiddlewares<RequestHandler>(TagsController.prototype.listMyTags)),

            async function TagsController_listMyTags(request: ExRequest, response: ExResponse, next: any) {

            // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa

            let validatedArgs: any[] = [];
            try {
                validatedArgs = templateService.getValidatedArgs({ args: argsTagsController_listMyTags, request, response, next });

                const controller = new TagsController();

              await templateService.apiHandler({
                methodName: 'listMyTags',
                controller,
                response,
                next,
                validatedArgs,
                successStatus: undefined,
              });
            } catch (err) {
                return next(err);
            }
        });
        // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
        const argsTagsController_listMyShoppingListTags: Record<string, TsoaRoute.ParameterSchema> = {
                req: {"in":"request","name":"req","required":true,"dataType":"object"},
        };
        app.get('/tags/shopping-lists',
            authenticateMiddleware([{"jwt":[]}]),
            ...(fetchMiddlewares<RequestHandler>(TagsController)),
            ...(fetchMiddlewares<RequestHandler>(TagsController.prototype.listMyShoppingListTags)),

            async function TagsController_listMyShoppingListTags(request: ExRequest, response: ExResponse, next: any) {

            // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa

            let validatedArgs: any[] = [];
            try {
                validatedArgs = templateService.getValidatedArgs({ args: argsTagsController_listMyShoppingListTags, request, response, next });

                const controller = new TagsController();

              await templateService.apiHandler({
                methodName: 'listMyShoppingListTags',
                controller,
                response,
                next,
                validatedArgs,
                successStatus: undefined,
              });
            } catch (err) {
                return next(err);
            }
        });
        // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
        const argsShoppingListItemsController_listItems: Record<string, TsoaRoute.ParameterSchema> = {
                req: {"in":"request","name":"req","required":true,"dataType":"object"},
                listUuid: {"in":"path","name":"listUuid","required":true,"dataType":"string"},
        };
        app.get('/shopping-lists/:listUuid/items',
            authenticateMiddleware([{"jwt":[]}]),
            ...(fetchMiddlewares<RequestHandler>(ShoppingListItemsController)),
            ...(fetchMiddlewares<RequestHandler>(ShoppingListItemsController.prototype.listItems)),

            async function ShoppingListItemsController_listItems(request: ExRequest, response: ExResponse, next: any) {

            // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa

            let validatedArgs: any[] = [];
            try {
                validatedArgs = templateService.getValidatedArgs({ args: argsShoppingListItemsController_listItems, request, response, next });

                const controller = new ShoppingListItemsController();

              await templateService.apiHandler({
                methodName: 'listItems',
                controller,
                response,
                next,
                validatedArgs,
                successStatus: undefined,
              });
            } catch (err) {
                return next(err);
            }
        });
        // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
        const argsShoppingListItemsController_addItem: Record<string, TsoaRoute.ParameterSchema> = {
                req: {"in":"request","name":"req","required":true,"dataType":"object"},
                listUuid: {"in":"path","name":"listUuid","required":true,"dataType":"string"},
                body: {"in":"body","name":"body","required":true,"ref":"ShoppingListItemCreateRequest"},
        };
        app.post('/shopping-lists/:listUuid/items',
            authenticateMiddleware([{"jwt":[]}]),
            ...(fetchMiddlewares<RequestHandler>(ShoppingListItemsController)),
            ...(fetchMiddlewares<RequestHandler>(ShoppingListItemsController.prototype.addItem)),

            async function ShoppingListItemsController_addItem(request: ExRequest, response: ExResponse, next: any) {

            // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa

            let validatedArgs: any[] = [];
            try {
                validatedArgs = templateService.getValidatedArgs({ args: argsShoppingListItemsController_addItem, request, response, next });

                const controller = new ShoppingListItemsController();

              await templateService.apiHandler({
                methodName: 'addItem',
                controller,
                response,
                next,
                validatedArgs,
                successStatus: 201,
              });
            } catch (err) {
                return next(err);
            }
        });
        // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
        const argsShoppingListItemsController_updateItem: Record<string, TsoaRoute.ParameterSchema> = {
                req: {"in":"request","name":"req","required":true,"dataType":"object"},
                listUuid: {"in":"path","name":"listUuid","required":true,"dataType":"string"},
                itemUuid: {"in":"path","name":"itemUuid","required":true,"dataType":"string"},
                body: {"in":"body","name":"body","required":true,"ref":"ShoppingListItemUpdateRequest"},
        };
        app.patch('/shopping-lists/:listUuid/items/:itemUuid',
            authenticateMiddleware([{"jwt":[]}]),
            ...(fetchMiddlewares<RequestHandler>(ShoppingListItemsController)),
            ...(fetchMiddlewares<RequestHandler>(ShoppingListItemsController.prototype.updateItem)),

            async function ShoppingListItemsController_updateItem(request: ExRequest, response: ExResponse, next: any) {

            // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa

            let validatedArgs: any[] = [];
            try {
                validatedArgs = templateService.getValidatedArgs({ args: argsShoppingListItemsController_updateItem, request, response, next });

                const controller = new ShoppingListItemsController();

              await templateService.apiHandler({
                methodName: 'updateItem',
                controller,
                response,
                next,
                validatedArgs,
                successStatus: undefined,
              });
            } catch (err) {
                return next(err);
            }
        });
        // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
        const argsShoppingListItemsController_setChecked: Record<string, TsoaRoute.ParameterSchema> = {
                req: {"in":"request","name":"req","required":true,"dataType":"object"},
                listUuid: {"in":"path","name":"listUuid","required":true,"dataType":"string"},
                itemUuid: {"in":"path","name":"itemUuid","required":true,"dataType":"string"},
                body: {"in":"body","name":"body","required":true,"ref":"ShoppingListItemCheckRequest"},
        };
        app.put('/shopping-lists/:listUuid/items/:itemUuid/checked',
            authenticateMiddleware([{"jwt":[]}]),
            ...(fetchMiddlewares<RequestHandler>(ShoppingListItemsController)),
            ...(fetchMiddlewares<RequestHandler>(ShoppingListItemsController.prototype.setChecked)),

            async function ShoppingListItemsController_setChecked(request: ExRequest, response: ExResponse, next: any) {

            // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa

            let validatedArgs: any[] = [];
            try {
                validatedArgs = templateService.getValidatedArgs({ args: argsShoppingListItemsController_setChecked, request, response, next });

                const controller = new ShoppingListItemsController();

              await templateService.apiHandler({
                methodName: 'setChecked',
                controller,
                response,
                next,
                validatedArgs,
                successStatus: undefined,
              });
            } catch (err) {
                return next(err);
            }
        });
        // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
        const argsShoppingListItemsController_deleteItem: Record<string, TsoaRoute.ParameterSchema> = {
                req: {"in":"request","name":"req","required":true,"dataType":"object"},
                listUuid: {"in":"path","name":"listUuid","required":true,"dataType":"string"},
                itemUuid: {"in":"path","name":"itemUuid","required":true,"dataType":"string"},
        };
        app.delete('/shopping-lists/:listUuid/items/:itemUuid',
            authenticateMiddleware([{"jwt":[]}]),
            ...(fetchMiddlewares<RequestHandler>(ShoppingListItemsController)),
            ...(fetchMiddlewares<RequestHandler>(ShoppingListItemsController.prototype.deleteItem)),

            async function ShoppingListItemsController_deleteItem(request: ExRequest, response: ExResponse, next: any) {

            // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa

            let validatedArgs: any[] = [];
            try {
                validatedArgs = templateService.getValidatedArgs({ args: argsShoppingListItemsController_deleteItem, request, response, next });

                const controller = new ShoppingListItemsController();

              await templateService.apiHandler({
                methodName: 'deleteItem',
                controller,
                response,
                next,
                validatedArgs,
                successStatus: undefined,
              });
            } catch (err) {
                return next(err);
            }
        });
        // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
        const argsShoppingListsController_listMyLists: Record<string, TsoaRoute.ParameterSchema> = {
                req: {"in":"request","name":"req","required":true,"dataType":"object"},
                tags: {"in":"query","name":"tags","dataType":"array","array":{"dataType":"refAlias","ref":"TagName"},"validators":{"maxItems":{"errorMsg":"Please provide at most 10 tags","value":10}}},
                match: {"in":"query","name":"match","dataType":"union","subSchemas":[{"dataType":"enum","enums":["all"]},{"dataType":"enum","enums":["any"]}]},
                q: {"in":"query","name":"q","dataType":"string","validators":{"minLength":{"errorMsg":"Please provide at least 1 character to search for","value":1},"maxLength":{"errorMsg":"Please provide at most 128 characters to search for","value":128}}},
                limit: {"in":"query","name":"limit","dataType":"integer","validators":{"isInt":{"errorMsg":"Please provide a whole number"},"minimum":{"errorMsg":"Please provide a limit of at least 1","value":1},"maximum":{"errorMsg":"Please provide a limit of at most 50","value":50}}},
                cursor: {"in":"query","name":"cursor","dataType":"string","validators":{"maxLength":{"errorMsg":"Please provide the nextCursor of a previous page as the cursor","value":256}}},
        };
        app.get('/shopping-lists',
            authenticateMiddleware([{"jwt":[]}]),
            ...(fetchMiddlewares<RequestHandler>(ShoppingListsController)),
            ...(fetchMiddlewares<RequestHandler>(ShoppingListsController.prototype.listMyLists)),

            async function ShoppingListsController_listMyLists(request: ExRequest, response: ExResponse, next: any) {

            // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa

            let validatedArgs: any[] = [];
            try {
                validatedArgs = templateService.getValidatedArgs({ args: argsShoppingListsController_listMyLists, request, response, next });

                const controller = new ShoppingListsController();

              await templateService.apiHandler({
                methodName: 'listMyLists',
                controller,
                response,
                next,
                validatedArgs,
                successStatus: undefined,
              });
            } catch (err) {
                return next(err);
            }
        });
        // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
        const argsShoppingListsController_createList: Record<string, TsoaRoute.ParameterSchema> = {
                req: {"in":"request","name":"req","required":true,"dataType":"object"},
                body: {"in":"body","name":"body","required":true,"ref":"ShoppingListCreateRequest"},
        };
        app.post('/shopping-lists/create',
            authenticateMiddleware([{"jwt":[]}]),
            ...(fetchMiddlewares<RequestHandler>(ShoppingListsController)),
            ...(fetchMiddlewares<RequestHandler>(ShoppingListsController.prototype.createList)),

            async function ShoppingListsController_createList(request: ExRequest, response: ExResponse, next: any) {

            // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa

            let validatedArgs: any[] = [];
            try {
                validatedArgs = templateService.getValidatedArgs({ args: argsShoppingListsController_createList, request, response, next });

                const controller = new ShoppingListsController();

              await templateService.apiHandler({
                methodName: 'createList',
                controller,
                response,
                next,
                validatedArgs,
                successStatus: 201,
              });
            } catch (err) {
                return next(err);
            }
        });
        // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
        const argsShoppingListsController_getList: Record<string, TsoaRoute.ParameterSchema> = {
                req: {"in":"request","name":"req","required":true,"dataType":"object"},
                listUuid: {"in":"path","name":"listUuid","required":true,"dataType":"string"},
        };
        app.get('/shopping-lists/:listUuid',
            authenticateMiddleware([{"jwt":[]}]),
            ...(fetchMiddlewares<RequestHandler>(ShoppingListsController)),
            ...(fetchMiddlewares<RequestHandler>(ShoppingListsController.prototype.getList)),

            async function ShoppingListsController_getList(request: ExRequest, response: ExResponse, next: any) {

            // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa

            let validatedArgs: any[] = [];
            try {
                validatedArgs = templateService.getValidatedArgs({ args: argsShoppingListsController_getList, request, response, next });

                const controller = new ShoppingListsController();

              await templateService.apiHandler({
                methodName: 'getList',
                controller,
                response,
                next,
                validatedArgs,
                successStatus: undefined,
              });
            } catch (err) {
                return next(err);
            }
        });
        // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
        const argsShoppingListsController_listAssignments: Record<string, TsoaRoute.ParameterSchema> = {
                req: {"in":"request","name":"req","required":true,"dataType":"object"},
                listUuid: {"in":"path","name":"listUuid","required":true,"dataType":"string"},
        };
        app.get('/shopping-lists/:listUuid/assignments',
            authenticateMiddleware([{"jwt":[]}]),
            ...(fetchMiddlewares<RequestHandler>(ShoppingListsController)),
            ...(fetchMiddlewares<RequestHandler>(ShoppingListsController.prototype.listAssignments)),

            async function ShoppingListsController_listAssignments(request: ExRequest, response: ExResponse, next: any) {

            // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa

            let validatedArgs: any[] = [];
            try {
                validatedArgs = templateService.getValidatedArgs({ args: argsShoppingListsController_listAssignments, request, response, next });

                const controller = new ShoppingListsController();

              await templateService.apiHandler({
                methodName: 'listAssignments',
                controller,
                response,
                next,
                validatedArgs,
                successStatus: undefined,
              });
            } catch (err) {
                return next(err);
            }
        });
        // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
        const argsShoppingListsController_removeAssignment: Record<string, TsoaRoute.ParameterSchema> = {
                req: {"in":"request","name":"req","required":true,"dataType":"object"},
                listUuid: {"in":"path","name":"listUuid","required":true,"dataType":"string"},
                userUuid: {"in":"path","name":"userUuid","required":true,"dataType":"string"},
        };
        app.delete('/shopping-lists/:listUuid/assignments/:userUuid',
            authenticateMiddleware([{"jwt":[]}]),
            ...(fetchMiddlewares<RequestHandler>(ShoppingListsController)),
            ...(fetchMiddlewares<RequestHandler>(ShoppingListsController.prototype.removeAssignment)),

            async function ShoppingListsController_removeAssignment(request: ExRequest, response: ExResponse, next: any) {

            // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa

            let validatedArgs: any[] = [];
            try {
                validatedArgs = templateService.getValidatedArgs({ args: argsShoppingListsController_removeAssignment, request, response, next });

                const controller = new ShoppingListsController();

              await templateService.apiHandler({
                methodName: 'removeAssignment',
                controller,
                response,
                next,
                validatedArgs,
                successStatus: undefined,
              });
            } catch (err) {
                return next(err);
            }
        });
        // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
        const argsShoppingListsController_updateList: Record<string, TsoaRoute.ParameterSchema> = {
                req: {"in":"request","name":"req","required":true,"dataType":"object"},
                listUuid: {"in":"path","name":"listUuid","required":true,"dataType":"string"},
                body: {"in":"body","name":"body","required":true,"ref":"ShoppingListUpdateRequest"},
        };
        app.patch('/shopping-lists/:listUuid',
            authenticateMiddleware([{"jwt":[]}]),
            ...(fetchMiddlewares<RequestHandler>(ShoppingListsController)),
            ...(fetchMiddlewares<RequestHandler>(ShoppingListsController.prototype.updateList)),

            async function ShoppingListsController_updateList(request: ExRequest, response: ExResponse, next: any) {

            // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa

            let validatedArgs: any[] = [];
            try {
                validatedArgs = templateService.getValidatedArgs({ args: argsShoppingListsController_updateList, request, response, next });

                const controller = new ShoppingListsController();

              await templateService.apiHandler({
                methodName: 'updateList',
                controller,
                response,
                next,
                validatedArgs,
                successStatus: undefined,
              });
            } catch (err) {
                return next(err);
            }
        });
        // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
        const argsShoppingListsController_setCurrency: Record<string, TsoaRoute.ParameterSchema> = {
                req: {"in":"request","name":"req","required":true,"dataType":"object"},
                listUuid: {"in":"path","name":"listUuid","required":true,"dataType":"string"},
                body: {"in":"body","name":"body","required":true,"ref":"ShoppingListCurrencyRequest"},
        };
        app.put('/shopping-lists/:listUuid/currency',
            authenticateMiddleware([{"jwt":[]}]),
            ...(fetchMiddlewares<RequestHandler>(ShoppingListsController)),
            ...(fetchMiddlewares<RequestHandler>(ShoppingListsController.prototype.setCurrency)),

            async function ShoppingListsController_setCurrency(request: ExRequest, response: ExResponse, next: any) {

            // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa

            let validatedArgs: any[] = [];
            try {
                validatedArgs = templateService.getValidatedArgs({ args: argsShoppingListsController_setCurrency, request, response, next });

                const controller = new ShoppingListsController();

              await templateService.apiHandler({
                methodName: 'setCurrency',
                controller,
                response,
                next,
                validatedArgs,
                successStatus: undefined,
              });
            } catch (err) {
                return next(err);
            }
        });
        // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
        const argsShoppingListsController_deleteList: Record<string, TsoaRoute.ParameterSchema> = {
                req: {"in":"request","name":"req","required":true,"dataType":"object"},
                listUuid: {"in":"path","name":"listUuid","required":true,"dataType":"string"},
        };
        app.delete('/shopping-lists/:listUuid',
            authenticateMiddleware([{"jwt":[]}]),
            ...(fetchMiddlewares<RequestHandler>(ShoppingListsController)),
            ...(fetchMiddlewares<RequestHandler>(ShoppingListsController.prototype.deleteList)),

            async function ShoppingListsController_deleteList(request: ExRequest, response: ExResponse, next: any) {

            // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa

            let validatedArgs: any[] = [];
            try {
                validatedArgs = templateService.getValidatedArgs({ args: argsShoppingListsController_deleteList, request, response, next });

                const controller = new ShoppingListsController();

              await templateService.apiHandler({
                methodName: 'deleteList',
                controller,
                response,
                next,
                validatedArgs,
                successStatus: undefined,
              });
            } catch (err) {
                return next(err);
            }
        });
        // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
        const argsShoppingListsController_assignList: Record<string, TsoaRoute.ParameterSchema> = {
                req: {"in":"request","name":"req","required":true,"dataType":"object"},
                body: {"in":"body","name":"body","required":true,"ref":"ShoppingListOnUserCreateRequest"},
        };
        app.post('/shopping-lists/assign',
            authenticateMiddleware([{"jwt":[]}]),
            ...(fetchMiddlewares<RequestHandler>(ShoppingListsController)),
            ...(fetchMiddlewares<RequestHandler>(ShoppingListsController.prototype.assignList)),

            async function ShoppingListsController_assignList(request: ExRequest, response: ExResponse, next: any) {

            // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa

            let validatedArgs: any[] = [];
            try {
                validatedArgs = templateService.getValidatedArgs({ args: argsShoppingListsController_assignList, request, response, next });

                const controller = new ShoppingListsController();

              await templateService.apiHandler({
                methodName: 'assignList',
                controller,
                response,
                next,
                validatedArgs,
                successStatus: 201,
              });
            } catch (err) {
                return next(err);
            }
        });
        // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
        const argsShoppingCategoriesController_listCategories: Record<string, TsoaRoute.ParameterSchema> = {
        };
        app.get('/shopping-categories',
            authenticateMiddleware([{"jwt":[]}]),
            ...(fetchMiddlewares<RequestHandler>(ShoppingCategoriesController)),
            ...(fetchMiddlewares<RequestHandler>(ShoppingCategoriesController.prototype.listCategories)),

            async function ShoppingCategoriesController_listCategories(request: ExRequest, response: ExResponse, next: any) {

            // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa

            let validatedArgs: any[] = [];
            try {
                validatedArgs = templateService.getValidatedArgs({ args: argsShoppingCategoriesController_listCategories, request, response, next });

                const controller = new ShoppingCategoriesController();

              await templateService.apiHandler({
                methodName: 'listCategories',
                controller,
                response,
                next,
                validatedArgs,
                successStatus: undefined,
              });
            } catch (err) {
                return next(err);
            }
        });
        // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
        const argsShoppingCategoriesController_createCategory: Record<string, TsoaRoute.ParameterSchema> = {
                req: {"in":"request","name":"req","required":true,"dataType":"object"},
                body: {"in":"body","name":"body","required":true,"ref":"ShoppingCategoryRequest"},
        };
        app.post('/shopping-categories',
            authenticateMiddleware([{"jwt":[]}]),
            ...(fetchMiddlewares<RequestHandler>(ShoppingCategoriesController)),
            ...(fetchMiddlewares<RequestHandler>(ShoppingCategoriesController.prototype.createCategory)),

            async function ShoppingCategoriesController_createCategory(request: ExRequest, response: ExResponse, next: any) {

            // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa

            let validatedArgs: any[] = [];
            try {
                validatedArgs = templateService.getValidatedArgs({ args: argsShoppingCategoriesController_createCategory, request, response, next });

                const controller = new ShoppingCategoriesController();

              await templateService.apiHandler({
                methodName: 'createCategory',
                controller,
                response,
                next,
                validatedArgs,
                successStatus: 201,
              });
            } catch (err) {
                return next(err);
            }
        });
        // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
        const argsShoppingCategoriesController_reorderCategories: Record<string, TsoaRoute.ParameterSchema> = {
                req: {"in":"request","name":"req","required":true,"dataType":"object"},
                body: {"in":"body","name":"body","required":true,"ref":"ShoppingCategoryOrderRequest"},
        };
        app.put('/shopping-categories/order',
            authenticateMiddleware([{"jwt":[]}]),
            ...(fetchMiddlewares<RequestHandler>(ShoppingCategoriesController)),
            ...(fetchMiddlewares<RequestHandler>(ShoppingCategoriesController.prototype.reorderCategories)),

            async function ShoppingCategoriesController_reorderCategories(request: ExRequest, response: ExResponse, next: any) {

            // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa

            let validatedArgs: any[] = [];
            try {
                validatedArgs = templateService.getValidatedArgs({ args: argsShoppingCategoriesController_reorderCategories, request, response, next });

                const controller = new ShoppingCategoriesController();

              await templateService.apiHandler({
                methodName: 'reorderCategories',
                controller,
                response,
                next,
                validatedArgs,
                successStatus: undefined,
              });
            } catch (err) {
                return next(err);
            }
        });
        // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
        const argsShoppingCategoriesController_updateCategory: Record<string, TsoaRoute.ParameterSchema> = {
                req: {"in":"request","name":"req","required":true,"dataType":"object"},
                categoryUuid: {"in":"path","name":"categoryUuid","required":true,"dataType":"string"},
                body: {"in":"body","name":"body","required":true,"ref":"ShoppingCategoryUpdateRequest"},
        };
        app.patch('/shopping-categories/:categoryUuid',
            authenticateMiddleware([{"jwt":[]}]),
            ...(fetchMiddlewares<RequestHandler>(ShoppingCategoriesController)),
            ...(fetchMiddlewares<RequestHandler>(ShoppingCategoriesController.prototype.updateCategory)),

            async function ShoppingCategoriesController_updateCategory(request: ExRequest, response: ExResponse, next: any) {

            // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa

            let validatedArgs: any[] = [];
            try {
                validatedArgs = templateService.getValidatedArgs({ args: argsShoppingCategoriesController_updateCategory, request, response, next });

                const controller = new ShoppingCategoriesController();

              await templateService.apiHandler({
                methodName: 'updateCategory',
                controller,
                response,
                next,
                validatedArgs,
                successStatus: undefined,
              });
            } catch (err) {
                return next(err);
            }
        });
        // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
        const argsShoppingCategoriesController_deleteCategory: Record<string, TsoaRoute.ParameterSchema> = {
                req: {"in":"request","name":"req","required":true,"dataType":"object"},
                categoryUuid: {"in":"path","name":"categoryUuid","required":true,"dataType":"string"},
        };
        app.delete('/shopping-categories/:categoryUuid',
            authenticateMiddleware([{"jwt":[]}]),
            ...(fetchMiddlewares<RequestHandler>(ShoppingCategoriesController)),
            ...(fetchMiddlewares<RequestHandler>(ShoppingCategoriesController.prototype.deleteCategory)),

            async function ShoppingCategoriesController_deleteCategory(request: ExRequest, response: ExResponse, next: any) {

            // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa

            let validatedArgs: any[] = [];
            try {
                validatedArgs = templateService.getValidatedArgs({ args: argsShoppingCategoriesController_deleteCategory, request, response, next });

                const controller = new ShoppingCategoriesController();

              await templateService.apiHandler({
                methodName: 'deleteCategory',
                controller,
                response,
                next,
                validatedArgs,
                successStatus: undefined,
              });
            } catch (err) {
                return next(err);
            }
        });
        // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
        const argsSettingsController_getSettings: Record<string, TsoaRoute.ParameterSchema> = {
        };
        app.get('/settings',
            ...(fetchMiddlewares<RequestHandler>(SettingsController)),
            ...(fetchMiddlewares<RequestHandler>(SettingsController.prototype.getSettings)),

            async function SettingsController_getSettings(request: ExRequest, response: ExResponse, next: any) {

            // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa

            let validatedArgs: any[] = [];
            try {
                validatedArgs = templateService.getValidatedArgs({ args: argsSettingsController_getSettings, request, response, next });

                const controller = new SettingsController();

              await templateService.apiHandler({
                methodName: 'getSettings',
                controller,
                response,
                next,
                validatedArgs,
                successStatus: undefined,
              });
            } catch (err) {
                return next(err);
            }
        });
        // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
        const argsSettingsController_updateSettings: Record<string, TsoaRoute.ParameterSchema> = {
                req: {"in":"request","name":"req","required":true,"dataType":"object"},
                body: {"in":"body","name":"body","required":true,"ref":"SystemSettingsUpdateRequest"},
        };
        app.patch('/settings',
            authenticateMiddleware([{"jwt":[]}]),
            ...(fetchMiddlewares<RequestHandler>(SettingsController)),
            ...(fetchMiddlewares<RequestHandler>(SettingsController.prototype.updateSettings)),

            async function SettingsController_updateSettings(request: ExRequest, response: ExResponse, next: any) {

            // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa

            let validatedArgs: any[] = [];
            try {
                validatedArgs = templateService.getValidatedArgs({ args: argsSettingsController_updateSettings, request, response, next });

                const controller = new SettingsController();

              await templateService.apiHandler({
                methodName: 'updateSettings',
                controller,
                response,
                next,
                validatedArgs,
                successStatus: undefined,
              });
            } catch (err) {
                return next(err);
            }
        });
        // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
        const argsProductsController_searchProducts: Record<string, TsoaRoute.ParameterSchema> = {
                req: {"in":"request","name":"req","required":true,"dataType":"object"},
                search: {"in":"query","name":"search","dataType":"string","validators":{"minLength":{"errorMsg":"Please provide at least 1 character to search for","value":1},"maxLength":{"errorMsg":"Please provide at most 64 characters to search for","value":64}}},
                source: {"in":"query","name":"source","dataType":"union","subSchemas":[{"dataType":"enum","enums":["all"]},{"dataType":"enum","enums":["system"]},{"dataType":"enum","enums":["mine"]}]},
                limit: {"in":"query","name":"limit","dataType":"integer","validators":{"isInt":{"errorMsg":"Please provide a whole number"},"minimum":{"errorMsg":"Please provide a limit of at least 1","value":1},"maximum":{"errorMsg":"Please provide a limit of at most 50","value":50}}},
                offset: {"in":"query","name":"offset","dataType":"integer","validators":{"isInt":{"errorMsg":"Please provide a whole number"},"minimum":{"errorMsg":"Please provide an offset of at least 0","value":0}}},
        };
        app.get('/products',
            authenticateMiddleware([{"jwt":[]}]),
            ...(fetchMiddlewares<RequestHandler>(ProductsController)),
            ...(fetchMiddlewares<RequestHandler>(ProductsController.prototype.searchProducts)),

            async function ProductsController_searchProducts(request: ExRequest, response: ExResponse, next: any) {

            // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa

            let validatedArgs: any[] = [];
            try {
                validatedArgs = templateService.getValidatedArgs({ args: argsProductsController_searchProducts, request, response, next });

                const controller = new ProductsController();

              await templateService.apiHandler({
                methodName: 'searchProducts',
                controller,
                response,
                next,
                validatedArgs,
                successStatus: undefined,
              });
            } catch (err) {
                return next(err);
            }
        });
        // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
        const argsProductsController_createProduct: Record<string, TsoaRoute.ParameterSchema> = {
                req: {"in":"request","name":"req","required":true,"dataType":"object"},
                body: {"in":"body","name":"body","required":true,"ref":"ProductCreateRequest"},
        };
        app.post('/products',
            authenticateMiddleware([{"jwt":[]}]),
            ...(fetchMiddlewares<RequestHandler>(ProductsController)),
            ...(fetchMiddlewares<RequestHandler>(ProductsController.prototype.createProduct)),

            async function ProductsController_createProduct(request: ExRequest, response: ExResponse, next: any) {

            // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa

            let validatedArgs: any[] = [];
            try {
                validatedArgs = templateService.getValidatedArgs({ args: argsProductsController_createProduct, request, response, next });

                const controller = new ProductsController();

              await templateService.apiHandler({
                methodName: 'createProduct',
                controller,
                response,
                next,
                validatedArgs,
                successStatus: 201,
              });
            } catch (err) {
                return next(err);
            }
        });
        // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
        const argsProductsController_updateProduct: Record<string, TsoaRoute.ParameterSchema> = {
                req: {"in":"request","name":"req","required":true,"dataType":"object"},
                productUuid: {"in":"path","name":"productUuid","required":true,"dataType":"string"},
                body: {"in":"body","name":"body","required":true,"ref":"ProductUpdateRequest"},
        };
        app.patch('/products/:productUuid',
            authenticateMiddleware([{"jwt":[]}]),
            ...(fetchMiddlewares<RequestHandler>(ProductsController)),
            ...(fetchMiddlewares<RequestHandler>(ProductsController.prototype.updateProduct)),

            async function ProductsController_updateProduct(request: ExRequest, response: ExResponse, next: any) {

            // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa

            let validatedArgs: any[] = [];
            try {
                validatedArgs = templateService.getValidatedArgs({ args: argsProductsController_updateProduct, request, response, next });

                const controller = new ProductsController();

              await templateService.apiHandler({
                methodName: 'updateProduct',
                controller,
                response,
                next,
                validatedArgs,
                successStatus: undefined,
              });
            } catch (err) {
                return next(err);
            }
        });
        // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
        const argsProductsController_deleteProduct: Record<string, TsoaRoute.ParameterSchema> = {
                req: {"in":"request","name":"req","required":true,"dataType":"object"},
                productUuid: {"in":"path","name":"productUuid","required":true,"dataType":"string"},
        };
        app.delete('/products/:productUuid',
            authenticateMiddleware([{"jwt":[]}]),
            ...(fetchMiddlewares<RequestHandler>(ProductsController)),
            ...(fetchMiddlewares<RequestHandler>(ProductsController.prototype.deleteProduct)),

            async function ProductsController_deleteProduct(request: ExRequest, response: ExResponse, next: any) {

            // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa

            let validatedArgs: any[] = [];
            try {
                validatedArgs = templateService.getValidatedArgs({ args: argsProductsController_deleteProduct, request, response, next });

                const controller = new ProductsController();

              await templateService.apiHandler({
                methodName: 'deleteProduct',
                controller,
                response,
                next,
                validatedArgs,
                successStatus: undefined,
              });
            } catch (err) {
                return next(err);
            }
        });
        // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
        const argsMemosController_listMyMemos: Record<string, TsoaRoute.ParameterSchema> = {
                req: {"in":"request","name":"req","required":true,"dataType":"object"},
                tags: {"in":"query","name":"tags","dataType":"array","array":{"dataType":"refAlias","ref":"TagName"},"validators":{"maxItems":{"errorMsg":"Please provide at most 10 tags","value":10}}},
                match: {"in":"query","name":"match","dataType":"union","subSchemas":[{"dataType":"enum","enums":["all"]},{"dataType":"enum","enums":["any"]}]},
                q: {"in":"query","name":"q","dataType":"string","validators":{"minLength":{"errorMsg":"Please provide at least 1 character to search for","value":1},"maxLength":{"errorMsg":"Please provide at most 128 characters to search for","value":128}}},
                limit: {"in":"query","name":"limit","dataType":"integer","validators":{"isInt":{"errorMsg":"Please provide a whole number"},"minimum":{"errorMsg":"Please provide a limit of at least 1","value":1},"maximum":{"errorMsg":"Please provide a limit of at most 50","value":50}}},
                cursor: {"in":"query","name":"cursor","dataType":"string","validators":{"maxLength":{"errorMsg":"Please provide the nextCursor of a previous page as the cursor","value":256}}},
        };
        app.get('/memos',
            authenticateMiddleware([{"jwt":[]}]),
            ...(fetchMiddlewares<RequestHandler>(MemosController)),
            ...(fetchMiddlewares<RequestHandler>(MemosController.prototype.listMyMemos)),

            async function MemosController_listMyMemos(request: ExRequest, response: ExResponse, next: any) {

            // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa

            let validatedArgs: any[] = [];
            try {
                validatedArgs = templateService.getValidatedArgs({ args: argsMemosController_listMyMemos, request, response, next });

                const controller = new MemosController();

              await templateService.apiHandler({
                methodName: 'listMyMemos',
                controller,
                response,
                next,
                validatedArgs,
                successStatus: undefined,
              });
            } catch (err) {
                return next(err);
            }
        });
        // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
        const argsMemosController_createMemo: Record<string, TsoaRoute.ParameterSchema> = {
                req: {"in":"request","name":"req","required":true,"dataType":"object"},
                body: {"in":"body","name":"body","required":true,"ref":"MemoCreateRequest"},
        };
        app.post('/memos/create',
            authenticateMiddleware([{"jwt":[]}]),
            ...(fetchMiddlewares<RequestHandler>(MemosController)),
            ...(fetchMiddlewares<RequestHandler>(MemosController.prototype.createMemo)),

            async function MemosController_createMemo(request: ExRequest, response: ExResponse, next: any) {

            // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa

            let validatedArgs: any[] = [];
            try {
                validatedArgs = templateService.getValidatedArgs({ args: argsMemosController_createMemo, request, response, next });

                const controller = new MemosController();

              await templateService.apiHandler({
                methodName: 'createMemo',
                controller,
                response,
                next,
                validatedArgs,
                successStatus: 201,
              });
            } catch (err) {
                return next(err);
            }
        });
        // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
        const argsMemosController_getMemo: Record<string, TsoaRoute.ParameterSchema> = {
                req: {"in":"request","name":"req","required":true,"dataType":"object"},
                memoUuid: {"in":"path","name":"memoUuid","required":true,"dataType":"string"},
        };
        app.get('/memos/:memoUuid',
            authenticateMiddleware([{"jwt":[]}]),
            ...(fetchMiddlewares<RequestHandler>(MemosController)),
            ...(fetchMiddlewares<RequestHandler>(MemosController.prototype.getMemo)),

            async function MemosController_getMemo(request: ExRequest, response: ExResponse, next: any) {

            // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa

            let validatedArgs: any[] = [];
            try {
                validatedArgs = templateService.getValidatedArgs({ args: argsMemosController_getMemo, request, response, next });

                const controller = new MemosController();

              await templateService.apiHandler({
                methodName: 'getMemo',
                controller,
                response,
                next,
                validatedArgs,
                successStatus: undefined,
              });
            } catch (err) {
                return next(err);
            }
        });
        // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
        const argsMemosController_listMemoAssignments: Record<string, TsoaRoute.ParameterSchema> = {
                req: {"in":"request","name":"req","required":true,"dataType":"object"},
                memoUuid: {"in":"path","name":"memoUuid","required":true,"dataType":"string"},
        };
        app.get('/memos/:memoUuid/assignments',
            authenticateMiddleware([{"jwt":[]}]),
            ...(fetchMiddlewares<RequestHandler>(MemosController)),
            ...(fetchMiddlewares<RequestHandler>(MemosController.prototype.listMemoAssignments)),

            async function MemosController_listMemoAssignments(request: ExRequest, response: ExResponse, next: any) {

            // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa

            let validatedArgs: any[] = [];
            try {
                validatedArgs = templateService.getValidatedArgs({ args: argsMemosController_listMemoAssignments, request, response, next });

                const controller = new MemosController();

              await templateService.apiHandler({
                methodName: 'listMemoAssignments',
                controller,
                response,
                next,
                validatedArgs,
                successStatus: undefined,
              });
            } catch (err) {
                return next(err);
            }
        });
        // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
        const argsMemosController_removeMemoAssignment: Record<string, TsoaRoute.ParameterSchema> = {
                req: {"in":"request","name":"req","required":true,"dataType":"object"},
                memoUuid: {"in":"path","name":"memoUuid","required":true,"dataType":"string"},
                userUuid: {"in":"path","name":"userUuid","required":true,"dataType":"string"},
        };
        app.delete('/memos/:memoUuid/assignments/:userUuid',
            authenticateMiddleware([{"jwt":[]}]),
            ...(fetchMiddlewares<RequestHandler>(MemosController)),
            ...(fetchMiddlewares<RequestHandler>(MemosController.prototype.removeMemoAssignment)),

            async function MemosController_removeMemoAssignment(request: ExRequest, response: ExResponse, next: any) {

            // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa

            let validatedArgs: any[] = [];
            try {
                validatedArgs = templateService.getValidatedArgs({ args: argsMemosController_removeMemoAssignment, request, response, next });

                const controller = new MemosController();

              await templateService.apiHandler({
                methodName: 'removeMemoAssignment',
                controller,
                response,
                next,
                validatedArgs,
                successStatus: undefined,
              });
            } catch (err) {
                return next(err);
            }
        });
        // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
        const argsMemosController_updateMemo: Record<string, TsoaRoute.ParameterSchema> = {
                req: {"in":"request","name":"req","required":true,"dataType":"object"},
                memoUuid: {"in":"path","name":"memoUuid","required":true,"dataType":"string"},
                body: {"in":"body","name":"body","required":true,"ref":"MemoUpdateRequest"},
        };
        app.patch('/memos/:memoUuid',
            authenticateMiddleware([{"jwt":[]}]),
            ...(fetchMiddlewares<RequestHandler>(MemosController)),
            ...(fetchMiddlewares<RequestHandler>(MemosController.prototype.updateMemo)),

            async function MemosController_updateMemo(request: ExRequest, response: ExResponse, next: any) {

            // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa

            let validatedArgs: any[] = [];
            try {
                validatedArgs = templateService.getValidatedArgs({ args: argsMemosController_updateMemo, request, response, next });

                const controller = new MemosController();

              await templateService.apiHandler({
                methodName: 'updateMemo',
                controller,
                response,
                next,
                validatedArgs,
                successStatus: undefined,
              });
            } catch (err) {
                return next(err);
            }
        });
        // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
        const argsMemosController_deleteMemo: Record<string, TsoaRoute.ParameterSchema> = {
                req: {"in":"request","name":"req","required":true,"dataType":"object"},
                memoUuid: {"in":"path","name":"memoUuid","required":true,"dataType":"string"},
        };
        app.delete('/memos/:memoUuid',
            authenticateMiddleware([{"jwt":[]}]),
            ...(fetchMiddlewares<RequestHandler>(MemosController)),
            ...(fetchMiddlewares<RequestHandler>(MemosController.prototype.deleteMemo)),

            async function MemosController_deleteMemo(request: ExRequest, response: ExResponse, next: any) {

            // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa

            let validatedArgs: any[] = [];
            try {
                validatedArgs = templateService.getValidatedArgs({ args: argsMemosController_deleteMemo, request, response, next });

                const controller = new MemosController();

              await templateService.apiHandler({
                methodName: 'deleteMemo',
                controller,
                response,
                next,
                validatedArgs,
                successStatus: undefined,
              });
            } catch (err) {
                return next(err);
            }
        });
        // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
        const argsMemosController_assignMemoToUser: Record<string, TsoaRoute.ParameterSchema> = {
                req: {"in":"request","name":"req","required":true,"dataType":"object"},
                body: {"in":"body","name":"body","required":true,"ref":"MemoOnUserCreateRequest"},
        };
        app.post('/memos/assign',
            authenticateMiddleware([{"jwt":[]}]),
            ...(fetchMiddlewares<RequestHandler>(MemosController)),
            ...(fetchMiddlewares<RequestHandler>(MemosController.prototype.assignMemoToUser)),

            async function MemosController_assignMemoToUser(request: ExRequest, response: ExResponse, next: any) {

            // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa

            let validatedArgs: any[] = [];
            try {
                validatedArgs = templateService.getValidatedArgs({ args: argsMemosController_assignMemoToUser, request, response, next });

                const controller = new MemosController();

              await templateService.apiHandler({
                methodName: 'assignMemoToUser',
                controller,
                response,
                next,
                validatedArgs,
                successStatus: 201,
              });
            } catch (err) {
                return next(err);
            }
        });
        // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
        const argsAuthController_register: Record<string, TsoaRoute.ParameterSchema> = {
                body: {"in":"body","name":"body","required":true,"ref":"RegisterRequest"},
        };
        app.post('/auth/register',
            ...(fetchMiddlewares<RequestHandler>(AuthController)),
            ...(fetchMiddlewares<RequestHandler>(AuthController.prototype.register)),

            async function AuthController_register(request: ExRequest, response: ExResponse, next: any) {

            // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa

            let validatedArgs: any[] = [];
            try {
                validatedArgs = templateService.getValidatedArgs({ args: argsAuthController_register, request, response, next });

                const controller = new AuthController();

              await templateService.apiHandler({
                methodName: 'register',
                controller,
                response,
                next,
                validatedArgs,
                successStatus: 201,
              });
            } catch (err) {
                return next(err);
            }
        });
        // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
        const argsAuthController_login: Record<string, TsoaRoute.ParameterSchema> = {
                body: {"in":"body","name":"body","required":true,"ref":"LoginRequest"},
        };
        app.post('/auth/login',
            ...(fetchMiddlewares<RequestHandler>(AuthController)),
            ...(fetchMiddlewares<RequestHandler>(AuthController.prototype.login)),

            async function AuthController_login(request: ExRequest, response: ExResponse, next: any) {

            // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa

            let validatedArgs: any[] = [];
            try {
                validatedArgs = templateService.getValidatedArgs({ args: argsAuthController_login, request, response, next });

                const controller = new AuthController();

              await templateService.apiHandler({
                methodName: 'login',
                controller,
                response,
                next,
                validatedArgs,
                successStatus: undefined,
              });
            } catch (err) {
                return next(err);
            }
        });
        // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
        const argsAuthController_verifyEmail: Record<string, TsoaRoute.ParameterSchema> = {
                body: {"in":"body","name":"body","required":true,"ref":"VerifyEmailRequest"},
        };
        app.post('/auth/verify-email',
            ...(fetchMiddlewares<RequestHandler>(AuthController)),
            ...(fetchMiddlewares<RequestHandler>(AuthController.prototype.verifyEmail)),

            async function AuthController_verifyEmail(request: ExRequest, response: ExResponse, next: any) {

            // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa

            let validatedArgs: any[] = [];
            try {
                validatedArgs = templateService.getValidatedArgs({ args: argsAuthController_verifyEmail, request, response, next });

                const controller = new AuthController();

              await templateService.apiHandler({
                methodName: 'verifyEmail',
                controller,
                response,
                next,
                validatedArgs,
                successStatus: undefined,
              });
            } catch (err) {
                return next(err);
            }
        });
        // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
        const argsAuthController_resendVerificationCode: Record<string, TsoaRoute.ParameterSchema> = {
                body: {"in":"body","name":"body","required":true,"ref":"ResendVerificationRequest"},
        };
        app.post('/auth/verify-email/resend',
            ...(fetchMiddlewares<RequestHandler>(AuthController)),
            ...(fetchMiddlewares<RequestHandler>(AuthController.prototype.resendVerificationCode)),

            async function AuthController_resendVerificationCode(request: ExRequest, response: ExResponse, next: any) {

            // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa

            let validatedArgs: any[] = [];
            try {
                validatedArgs = templateService.getValidatedArgs({ args: argsAuthController_resendVerificationCode, request, response, next });

                const controller = new AuthController();

              await templateService.apiHandler({
                methodName: 'resendVerificationCode',
                controller,
                response,
                next,
                validatedArgs,
                successStatus: undefined,
              });
            } catch (err) {
                return next(err);
            }
        });
        // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
        const argsAuthController_refresh: Record<string, TsoaRoute.ParameterSchema> = {
                req: {"in":"request","name":"req","required":true,"dataType":"object"},
        };
        app.post('/auth/refresh',
            ...(fetchMiddlewares<RequestHandler>(AuthController)),
            ...(fetchMiddlewares<RequestHandler>(AuthController.prototype.refresh)),

            async function AuthController_refresh(request: ExRequest, response: ExResponse, next: any) {

            // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa

            let validatedArgs: any[] = [];
            try {
                validatedArgs = templateService.getValidatedArgs({ args: argsAuthController_refresh, request, response, next });

                const controller = new AuthController();

              await templateService.apiHandler({
                methodName: 'refresh',
                controller,
                response,
                next,
                validatedArgs,
                successStatus: undefined,
              });
            } catch (err) {
                return next(err);
            }
        });
        // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
        const argsAuthController_logout: Record<string, TsoaRoute.ParameterSchema> = {
                req: {"in":"request","name":"req","required":true,"dataType":"object"},
        };
        app.post('/auth/logout',
            ...(fetchMiddlewares<RequestHandler>(AuthController)),
            ...(fetchMiddlewares<RequestHandler>(AuthController.prototype.logout)),

            async function AuthController_logout(request: ExRequest, response: ExResponse, next: any) {

            // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa

            let validatedArgs: any[] = [];
            try {
                validatedArgs = templateService.getValidatedArgs({ args: argsAuthController_logout, request, response, next });

                const controller = new AuthController();

              await templateService.apiHandler({
                methodName: 'logout',
                controller,
                response,
                next,
                validatedArgs,
                successStatus: undefined,
              });
            } catch (err) {
                return next(err);
            }
        });
        // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
        const argsAuthController_changePassword: Record<string, TsoaRoute.ParameterSchema> = {
                req: {"in":"request","name":"req","required":true,"dataType":"object"},
                body: {"in":"body","name":"body","required":true,"ref":"ChangePasswordRequest"},
        };
        app.put('/auth/password',
            authenticateMiddleware([{"jwt":[]}]),
            ...(fetchMiddlewares<RequestHandler>(AuthController)),
            ...(fetchMiddlewares<RequestHandler>(AuthController.prototype.changePassword)),

            async function AuthController_changePassword(request: ExRequest, response: ExResponse, next: any) {

            // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa

            let validatedArgs: any[] = [];
            try {
                validatedArgs = templateService.getValidatedArgs({ args: argsAuthController_changePassword, request, response, next });

                const controller = new AuthController();

              await templateService.apiHandler({
                methodName: 'changePassword',
                controller,
                response,
                next,
                validatedArgs,
                successStatus: undefined,
              });
            } catch (err) {
                return next(err);
            }
        });
        // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
        const argsAuthController_revokeExpiredTokens: Record<string, TsoaRoute.ParameterSchema> = {
                req: {"in":"request","name":"req","required":true,"dataType":"object"},
        };
        app.post('/auth/revoke-expired-tokens',
            authenticateMiddleware([{"jwt":[]}]),
            ...(fetchMiddlewares<RequestHandler>(AuthController)),
            ...(fetchMiddlewares<RequestHandler>(AuthController.prototype.revokeExpiredTokens)),

            async function AuthController_revokeExpiredTokens(request: ExRequest, response: ExResponse, next: any) {

            // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa

            let validatedArgs: any[] = [];
            try {
                validatedArgs = templateService.getValidatedArgs({ args: argsAuthController_revokeExpiredTokens, request, response, next });

                const controller = new AuthController();

              await templateService.apiHandler({
                methodName: 'revokeExpiredTokens',
                controller,
                response,
                next,
                validatedArgs,
                successStatus: undefined,
              });
            } catch (err) {
                return next(err);
            }
        });
        // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa

    // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa


    // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa

    function authenticateMiddleware(security: TsoaRoute.Security[] = []) {
        return async function runAuthenticationMiddleware(request: any, response: any, next: any) {

            // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa

            // keep track of failed auth attempts so we can hand back the most
            // recent one.  This behavior was previously existing so preserving it
            // here
            const failedAttempts: any[] = [];
            const pushAndRethrow = (error: any) => {
                failedAttempts.push(error);
                throw error;
            };

            const secMethodOrPromises: Promise<any>[] = [];
            const attempts: Promise<any>[] = [];
            for (const secMethod of security) {
                if (Object.keys(secMethod).length > 1) {
                    const secMethodAndPromises: Promise<any>[] = [];

                    for (const name in secMethod) {
                        secMethodAndPromises.push(
                            expressAuthenticationRecasted(request, name, secMethod[name], response)
                                .catch(pushAndRethrow)
                        );
                    }

                    // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa

                    attempts.push(...secMethodAndPromises);
                    secMethodOrPromises.push(Promise.all(secMethodAndPromises)
                        .then(users => { return users[0]; }));
                } else {
                    for (const name in secMethod) {
                        const attempt = expressAuthenticationRecasted(request, name, secMethod[name], response).catch(pushAndRethrow);
                        attempts.push(attempt);
                        secMethodOrPromises.push(attempt);
                    }
                }
            }

            // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa

            try {
                request['user'] = await Promise.any(secMethodOrPromises);

                // Response was sent in middleware, abort
                if (response.writableEnded) {
                    return;
                }

                next();
            }
            catch(err) {
                // An empty security entry (`@Security({})`) allows requests without credentials
                const fallback = isAnonymousFallback(security, attempts);
                const anonymous = fallback !== false && (await fallback);

                // Response was sent in middleware, abort
                if (response.writableEnded) {
                    return;
                }

                if (anonymous) {
                    return next();
                }

                const error = failureToReport(security, failedAttempts);
                error.status = error.status || 401;
                next(error);
            }

            // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
        }
    }

    // WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
}

// WARNING: This file was auto-generated with tsoa. Please do not modify it. Re-run tsoa to re-generate this file: https://github.com/lukeautry/tsoa
