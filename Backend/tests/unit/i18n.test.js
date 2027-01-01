// Checks the translation setup: the two locale files match, every key the code
// uses exists, and the Arabic text fills blanks, nests and picks plural forms right.
const fs = require("fs");
const path = require("path");

const en = require("../../src/locales/en.json");
const ar = require("../../src/locales/ar.json");
const { i18next, english, translate, isKey } = require("../../src/config/i18n");
const AppError = require("../../src/utils/appError");
const errorHandler = require("../../src/middlewares/errorHandler.middleware");
const { sendSuccess } = require("../../src/utils/apiResponse");
const { mockReq, mockRes, sent } = require("../helpers/http");

const PLURAL = /_(zero|one|two|few|many|other)$/;

/** { "venue.notFound": "Venue not found", ... } for every leaf of a locale file. */
function flatten(obj, prefix = "", out = {}) {
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (typeof v === "object") flatten(v, key, out);
    else out[key] = v;
  }
  return out;
}

const enKeys = flatten(en);
const arKeys = flatten(ar);
const blanks = (text) => (text.match(/{{\s*(\w+)\s*}}/g) || []).map((b) => b.replace(/[{}\s]/g, "")).sort();

/** A request as i18nMiddleware leaves it, in the given language. */
const reqIn = (lng) => mockReq({ t: i18next.getFixedT(lng), language: lng });

describe("locale files", () => {
  test("Arabic has every English key (directly or as plural forms)", () => {
    const missing = Object.keys(enKeys).filter(
      (key) => !(key in arKeys) && !(`${key}_other` in arKeys),
    );
    expect(missing).toEqual([]);
  });

  test("Arabic has no key that English lacks (except plural forms)", () => {
    const extra = Object.keys(arKeys).filter((key) => !(key.replace(PLURAL, "") in enKeys));
    expect(extra).toEqual([]);
  });

  test("each Arabic text fills the same blanks as the English one", () => {
    const wrong = Object.entries(enKeys)
      .filter(([key]) => key in arKeys)
      .filter(([key, text]) => JSON.stringify(blanks(text)) !== JSON.stringify(blanks(arKeys[key])))
      .map(([key]) => key);
    expect(wrong).toEqual([]);
  });

  test("every key written in the source code exists", () => {
    const namespaces = Object.keys(en).join("|");
    const keyLiteral = new RegExp(`["'\`]((?:${namespaces})\\.[A-Za-z_.]+)["'\`]`, "g");
    const srcDir = path.join(__dirname, "../../src");
    const files = ["controllers", "middlewares", "validators", "routes", "utils"]
      .flatMap((dir) => fs.readdirSync(path.join(srcDir, dir)).map((f) => path.join(srcDir, dir, f)))
      .concat(path.join(srcDir, "app.js"));

    const unknown = [];
    for (const file of files) {
      for (const line of fs.readFileSync(file, "utf8").split("\n")) {
        // "venue.city" in .filter({ "venue.city": "text" }) or .search([...]) is a data path, not a key
        if (line.includes(".search(")) continue;
        for (const match of line.matchAll(keyLiteral)) {
          const isObjectKey = line.slice(match.index + match[0].length).trimStart().startsWith(":");
          if (!isObjectKey && !isKey(match[1])) unknown.push(`${path.basename(file)}: ${match[1]}`);
        }
      }
    }
    expect(unknown).toEqual([]);
  });

  test("keys built from a value exist for every value", () => {
    for (const status of ["confirmed", "rejected"]) expect(isKey(`booking.updated_${status}`)).toBe(true);
    for (const status of ["new", "read", "resolved"]) expect(isKey(`contact.marked_${status}`)).toBe(true);
    for (const status of ["pending", "confirmed", "rejected", "cancelled"]) {
      expect(isKey(`bookingStatus.${status}`)).toBe(true);
    }
    for (const field of ["from", "to"]) expect(isKey(`validation.${field}Format`)).toBe(true);
    for (const field of ["startTime", "endTime"]) {
      expect(isKey(`validation.${field}Required`)).toBe(true);
      expect(isKey(`validation.${field}Format`)).toBe(true);
    }
  });
});

describe("translate", () => {
  test("uses the request's language, and English without a request", () => {
    expect(translate(reqIn("ar"), "venue.notFound")).toBe("الملعب غير موجود");
    expect(translate(reqIn("en"), "venue.notFound")).toBe("Venue not found");
    expect(translate(undefined, "venue.notFound")).toBe("Venue not found");
  });

  test("returns text that is not a key as it is", () => {
    expect(translate(reqIn("ar"), "Unexpected token } in JSON")).toBe("Unexpected token } in JSON");
    expect(english("File too large: 12MB")).toBe("File too large: 12MB");
  });

  test("fills blanks", () => {
    expect(translate(reqIn("ar"), "booking.invalidTime", { opening: "12:00", closing: "03:00" })).toBe(
      "وقت غير صالح. الملعب يعمل من 12:00 إلى 03:00",
    );
  });

  test("picks the Arabic plural form for the number", () => {
    const minutes = (count) => translate(reqIn("ar"), "common.tooManyRequests", { count });
    expect(minutes(1)).toBe("طلبات كثيرة جدًا. حاول مرة أخرى بعد دقيقة.");
    expect(minutes(2)).toBe("طلبات كثيرة جدًا. حاول مرة أخرى بعد دقيقتين.");
    expect(minutes(5)).toBe("طلبات كثيرة جدًا. حاول مرة أخرى بعد 5 دقائق.");
    expect(minutes(15)).toBe("طلبات كثيرة جدًا. حاول مرة أخرى بعد 15 دقيقة.");
    // English keeps its one text
    expect(english("common.tooManyRequests", { count: 2 })).toBe("Too many requests. Try again in 2 minute(s).");
  });

  test("translates a value inside a text (nesting)", () => {
    expect(translate(reqIn("ar"), "booking.alreadyStatus", { status: "confirmed" })).toBe(
      "حالة هذا الحجز بالفعل: مؤكد",
    );
    expect(english("booking.alreadyStatus", { status: "confirmed" })).toBe("Booking is already confirmed");

    expect(translate(reqIn("ar"), "validation.venue.required", { field: "streetAddress" })).toBe(
      "حقل عنوان الشارع مطلوب",
    );
    expect(english("validation.venue.required", { field: "streetAddress" })).toBe("Street address is required");
  });
});

describe("AppError", () => {
  test("keeps the key and params, with the English text as its message", () => {
    const err = new AppError("owner.photoLimit", 400, { max: 10, remaining: 3 });
    expect(err).toMatchObject({
      key: "owner.photoLimit",
      params: { max: 10, remaining: 3 },
      message: "A stadium can have 10 photos. You can add 3 more.",
      statusCode: 400,
    });
  });

  test("still takes plain text, without a key", () => {
    const err = new AppError("Something custom", 400);
    expect(err.message).toBe("Something custom");
    expect(err.key).toBeUndefined();
  });
});

describe("responses in Arabic", () => {
  test("errorHandler sends the Arabic text, the key as code, and logs English", () => {
    const res = mockRes();
    const req = { ...reqIn("ar"), method: "GET", originalUrl: "/api/v1/venues/9" };

    errorHandler(new AppError("venue.notFound", 404), req, res, jest.fn());

    expect(sent(res)).toEqual({
      status: 404,
      body: { success: false, error: { code: "venue.notFound", message: "الملعب غير موجود" } },
    });
    expect(console.warn).toHaveBeenCalledWith("GET /api/v1/venues/9 - 404 - Venue not found");
  });

  test("errorHandler translates multer's upload errors", () => {
    const res = mockRes();
    const err = Object.assign(new Error("File too large"), { name: "MulterError", code: "LIMIT_FILE_SIZE" });

    errorHandler(err, reqIn("ar"), res, jest.fn());

    expect(sent(res)).toEqual({
      status: 413,
      body: { success: false, error: { code: "upload.multer.LIMIT_FILE_SIZE", message: "حجم الملف كبير جدًا" } },
    });
  });

  test("a server error is hidden in Arabic too", () => {
    const res = mockRes();
    errorHandler(new Error("db password is wrong"), reqIn("ar"), res, jest.fn());
    expect(sent(res).body.error).toEqual({ code: "common.internal", message: "حدث خطأ في الخادم" });
  });

  test("sendSuccess sends the message in the request's language", () => {
    const res = mockRes();
    res.req = reqIn("ar");

    sendSuccess(res, null, "favorite.added", 201);

    expect(sent(res)).toEqual({
      status: 201,
      body: { success: true, message: "تمت الإضافة إلى المفضلة", data: null },
    });
  });
});
