const { Router } = require("express");

const {
  uploadProfilePicture,
  deleteProfilePicture,
  getUserProfile,
  updateUserProfile,
} = require("../controllers/user.controller");
const { updateProfileValidator } = require("../validators/user.validator");
const { changePasswordValidator } = require("../validators/auth.validator");

const { changePassword, deleteMe } = require("../controllers/auth.controller");

const { protect } = require("../middlewares/auth.middleware");
const upload = require("../middlewares/upload.middleware");

const router = Router();

router.use(protect);

router.get("/profile", getUserProfile);
router.patch("/profile", updateProfileValidator, updateUserProfile);
router.patch(
  "/profile/changePassword",
  changePasswordValidator,
  changePassword,
);
router.delete("/profile/deleteMe", deleteMe);

router.post(
  "/profile/picture",
  upload.single("profilePicture"),
  uploadProfilePicture,
);
router.delete("/profile/picture", deleteProfilePicture);

module.exports = router;
