const { body, param } = require("express-validator");

const validate = require("../middlewares/validateErrors.middleware");

const SPORT_CATEGORIES = [
  "football",
  "padel",
  "basketball",
  "tennis",
  "squash",
  "volleyball",
];
const PITCH_SIZES = [
  "five_a_side",
  "six_a_side",
  "seven_a_side",
  "nine_a_side",
  "eleven_a_side",
];
const PITCH_SURFACES = [
  "artificial_turf",
  "natural_grass",
  "indoor",
  "concrete",
];
const FACILITIES = [
  "floodlights",
  "parking",
  "changing_rooms",
  "showers",
  "water",
  "ball_included",
];

const TIME_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

// The field's name in the message ("Street address", "عنوان الشارع") comes from
// venueFields.<field> in src/locales, so these helpers only pass the field and the numbers.
const msg = (key, params) => ({ key: `validation.venue.${key}`, params });

const lengthMessage = (field, min, max) => msg("length", { field, min, max });
const oneOfMessage = (field, values) => msg("oneOf", { field, values: values.join(", ") });

const text = (field, min, max) =>
  body(field)
    .trim()
    .notEmpty()
    .withMessage(msg("required", { field }))
    .bail()
    .isLength({ min, max })
    .withMessage(lengthMessage(field, min, max));

const enumField = (field, values) =>
  body(field)
    .trim()
    .notEmpty()
    .withMessage(msg("required", { field }))
    .bail()
    .isIn(values)
    .withMessage(oneOfMessage(field, values));

const optionalField = (field) =>
  body(field)
    .customSanitizer((value) => (value === "" ? undefined : value))
    .optional();

const time = (field) =>
  optionalField(field)
    .matches(TIME_REGEX)
    .withMessage(msg("timeFormat", { field }));

const coordinate = (field, limit, otherField) => [
  optionalField(field)
    .isFloat({ min: -limit, max: limit })
    .withMessage(msg("coordinateRange", { field, limit }))
    .bail()
    .toFloat(),
  body(otherField)
    .if(body(field).notEmpty())
    .notEmpty()
    .withMessage("validation.venue.coordinatesTogether"),
];

const name = text("name", 2, 60);
const description = text("description", 10, 1000);
const city = text("city", 2, 50);
const neighborhood = text("neighborhood", 2, 50);
const streetAddress = text("streetAddress", 5, 150);

const sportCategory = enumField("sportCategory", SPORT_CATEGORIES);
const pitchSize = enumField("pitchSize", PITCH_SIZES);
const surface = enumField("surface", PITCH_SURFACES);

const hourlyPrice = body("hourlyPrice")
  .trim()
  .notEmpty()
  .withMessage("validation.venue.hourlyPriceRequired")
  .bail()
  .isInt({ min: 1, max: 100000 })
  .withMessage("validation.venue.hourlyPriceRange")
  .bail()
  .toInt();

const bookingDuration = optionalField("bookingDuration")
  .isInt({ min: 30, max: 240 })
  .withMessage("validation.venue.bookingDurationRange")
  .bail()
  .isDivisibleBy(30)
  .withMessage("validation.venue.bookingDurationStep")
  .bail()
  .toInt();

const contactPhone = body("contactPhone")
  .trim()
  .notEmpty()
  .withMessage("validation.venue.contactPhoneRequired")
  .bail()
  .isMobilePhone("ar-EG")
  .withMessage("validation.venue.contactPhoneInvalid");

const facilities = [
  body("facilities")
    .optional()
    .toArray()
    .custom((values) => new Set(values).size === values.length)
    .withMessage("validation.venue.facilitiesDuplicates"),
  body("facilities.*")
    .isIn(FACILITIES)
    .withMessage(msg("facilityOneOf", { values: FACILITIES.join(", ") })),
];

const openingTime = time("openingTime");
const closingTime = time("closingTime")
  .bail()
  .custom((value, { req }) => value !== (req.body.openingTime || "12:00"))
  .withMessage("owner.closingSameAsOpening");

const image = body("images")
  .custom((_, { req }) => Array.isArray(req.files) && req.files.length > 0)
  .withMessage("validation.venue.photoRequired");

const id = param("id")
  .isInt({ min: 1, max: 2147483647 })
  .withMessage("validation.venue.invalidId");

const instapayAddress = optionalField("instapayAddress")
  .trim()
  .isLength({ min: 3, max: 100 })
  .withMessage("validation.venue.instapayLength");

const rejectionReason = text("rejectionReason", 5, 500);

exports.createVenueValidator = [
  image,
  name,
  description,
  sportCategory,
  pitchSize,
  surface,
  hourlyPrice,
  bookingDuration,
  city,
  neighborhood,
  streetAddress,
  contactPhone,
  ...coordinate("latitude", 90, "longitude"),
  ...coordinate("longitude", 180, "latitude"),
  ...facilities,
  openingTime,
  closingTime,
  instapayAddress,
  validate,
];

exports.updateVenueValidator = [
  param("id").isInt({ min: 1, max: 2147483647 }).withMessage("validation.venue.invalidId"),
  optionalField("name").trim().isLength({ min: 2, max: 60 }).withMessage(lengthMessage("name", 2, 60)),
  optionalField("description").trim().isLength({ min: 10, max: 1000 }).withMessage(lengthMessage("description", 10, 1000)),
  optionalField("sportCategory").isIn(SPORT_CATEGORIES).withMessage(oneOfMessage("sportCategory", SPORT_CATEGORIES)),
  optionalField("pitchSize").isIn(PITCH_SIZES).withMessage(oneOfMessage("pitchSize", PITCH_SIZES)),
  optionalField("surface").isIn(PITCH_SURFACES).withMessage(oneOfMessage("surface", PITCH_SURFACES)),
  optionalField("hourlyPrice").isInt({ min: 1, max: 100000 }).withMessage("validation.venue.hourlyPriceRange").bail().toInt(),
  bookingDuration,
  optionalField("city").trim().isLength({ min: 2, max: 50 }).withMessage(lengthMessage("city", 2, 50)),
  optionalField("neighborhood").trim().isLength({ min: 2, max: 50 }).withMessage(lengthMessage("neighborhood", 2, 50)),
  optionalField("streetAddress").trim().isLength({ min: 5, max: 150 }).withMessage(lengthMessage("streetAddress", 5, 150)),
  optionalField("contactPhone").trim().isMobilePhone("ar-EG").withMessage("validation.venue.contactPhoneInvalid"),
  ...coordinate("latitude", 90, "longitude"),
  ...coordinate("longitude", 180, "latitude"),
  ...facilities,
  time("openingTime"),
  time("closingTime"),
  instapayAddress,
  validate,
];

exports.venueIdValidator = [id, validate];

exports.rejectVenueValidator = [id, rejectionReason, validate];
