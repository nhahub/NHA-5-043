const i18next = require("i18next");
const middleware = require("i18next-http-middleware");

const en = require("../locales/en.json");
const ar = require("../locales/ar.json");

i18next.use(middleware.LanguageDetector).init({
  resources: {
    en: { translation: en },
    ar: { translation: ar },
  },
  supportedLngs: ["en", "ar"],
  nonExplicitSupportedLngs: true, // "ar-EG" is treated as "ar"
  load: "languageOnly",
  fallbackLng: "en",
  initAsync: false, // the JSON files are already in memory, so load them now
  nsSeparator: false, // ":" in an English message is plain text, not a namespace
  interpolation: { escapeValue: false }, // we answer with JSON, not HTML
  detection: {
    // ?lng=ar first, then a "lang" cookie, then the Accept-Language header
    order: ["querystring", "cookie", "header"],
    lookupQuerystring: "lng",
    lookupCookie: "lang",
    caches: false,
  },
});

const isKey = (key) => typeof key === "string" && i18next.exists(key);

/** The English text of a key. Text that is not a key is returned as it is. */
const english = (key, params = {}) =>
  isKey(key) ? i18next.t(key, { ...params, lng: "en" }) : key;

/**
 * The text of a key in the request's language (set by i18nMiddleware).
 * Without a request (scripts, unit tests) it falls back to English.
 */
const translate = (req, key, params = {}) => {
  if (!isKey(key)) return key;
  return req && typeof req.t === "function" ? req.t(key, params) : english(key, params);
};

module.exports = {
  i18next,
  i18nMiddleware: middleware.handle(i18next),
  isKey,
  english,
  translate,
};
