const { Router } = require("express");

const rateLimit = require("../middlewares/rateLimit.middleware");
const { sendMessageValidator } = require("../validators/contact.validator");
const { sendMessage } = require("../controllers/contact.controller");

const router = Router();

router.post(
  "/",
  rateLimit({
    max: 5,
    windowMinutes: 15,
    message: "contact.rateLimited",
  }),
  sendMessageValidator,
  sendMessage,
);

module.exports = router;
