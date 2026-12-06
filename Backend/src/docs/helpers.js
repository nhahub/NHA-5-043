const SUCCESS_SCHEMA = { $ref: "#/components/schemas/SuccessResponse" };
const ERROR_SCHEMA = { $ref: "#/components/schemas/ErrorResponse" };

const MSG = {
  suspended: "Your account has been suspended. Please contact support.",
  wrongRole: "You do not have permission to perform this action",
};

const META = { page: 1, limit: 10, total: 1, totalPages: 1 };

const ok = (description, message, data = null, meta) => ({
  description,
  content: {
    "application/json": {
      schema: SUCCESS_SCHEMA,
      example: { success: true, message, data, ...(meta ? { meta } : {}) },
    },
  },
});

const errorBody = (message) => ({ success: false, error: { message } });

const fail = (description, messages) => {
  if (typeof messages === "string") {
    return {
      description,
      content: {
        "application/json": { schema: ERROR_SCHEMA, example: errorBody(messages) },
      },
    };
  }

  const examples = {};
  for (const [name, message] of Object.entries(messages)) {
    examples[name] = { summary: message, value: errorBody(message) };
  }
  return {
    description,
    content: { "application/json": { schema: ERROR_SCHEMA, examples } },
  };
};

const noContent = (description) => ({ description });

const ref = (name) => ({ $ref: `#/components/responses/${name}` });

const authErrors = ({ withRole = true, extra403 = {} } = {}) => ({
  401: ref("Unauthorized"),
  403: fail("Forbidden", {
    suspended: MSG.suspended,
    ...(withRole ? { wrongRole: MSG.wrongRole } : {}),
    ...extra403,
  }),
});

const bearer = [{ bearerAuth: [] }];

const pathId = (name, description) => ({
  name,
  in: "path",
  required: true,
  description,
  schema: { type: "integer", minimum: 1, maximum: 2147483647 },
  example: 1,
});

const q = (name, description, schema = { type: "string" }, extra = {}) => ({
  name,
  in: "query",
  required: false,
  description,
  schema,
  ...extra,
});

const pageParams = [
  { $ref: "#/components/parameters/page" },
  { $ref: "#/components/parameters/limit" },
  { $ref: "#/components/parameters/fields" },
];

const sortParam = (fields, defaultSort) =>
  q(
    "sort",
    `Comma separated. Prefix with "-" for descending. Allowed: ${fields.join(", ")}. Default: ${defaultSort}`,
    { type: "string" },
    { example: defaultSort },
  );

const listQueryErrors = (sortFields) => ({
  badSort: `You can only sort by: ${sortFields.join(", ")}`,
  badField: "Unknown field(s): foo. You can use: id, name, ...",
  badNumber: "hourlyPrice must be a number",
});

const jsonBody = (schema, example, required = true) => ({
  required,
  content: { "application/json": { schema, example } },
});

const multipartBody = (schema, encoding) => ({
  required: true,
  content: { "multipart/form-data": { schema, ...(encoding ? { encoding } : {}) } },
});

module.exports = {
  MSG,
  META,
  ok,
  fail,
  noContent,
  ref,
  authErrors,
  bearer,
  pathId,
  q,
  pageParams,
  sortParam,
  listQueryErrors,
  jsonBody,
  multipartBody,
};
