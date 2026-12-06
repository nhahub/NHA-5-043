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
    message: "You've sent several messages already. Please wait a few minutes before sending another.",
  }),
  sendMessageValidator,
  sendMessage,
);

module.exports = router;
