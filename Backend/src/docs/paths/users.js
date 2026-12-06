const { ok, fail, noContent, authErrors, bearer, jsonBody, multipartBody } = require("../helpers");
const ex = require("../examples");

const tags = ["Users"];
const auth = authErrors({ withRole: false });

module.exports = {
  "/users/profile": {
    get: {
      tags,
      summary: "My profile",
      security: bearer,
      responses: {
        200: ok("Profile", "User profile retrieved successfully", { user: ex.user }),
        ...auth,
        404: fail("Account was deleted", "User not found"),
      },
    },
    patch: {
      tags,
      summary: "Update my profile",
      description: "Send only the fields that changed. Role, password and status can't be changed here.",
      security: bearer,
      requestBody: jsonBody(
        {
          type: "object",
          minProperties: 1,
          properties: {
            name: { type: "string", minLength: 2, maxLength: 30 },
            email: { type: "string", format: "email" },
            phone: { type: "string", description: "Egyptian mobile number" },
          },
        },
        { name: "Omar G.", phone: "01112345678" },
      ),
      responses: {
        200: ok("Profile updated", "User profile updated successfully", {
          user: { ...ex.user, name: "Omar G.", phone: "01112345678" },
        }),
        400: fail("Validation error", {
          empty: "Send at least one of: name, email, phone",
          name: "Name must be 2-30 characters",
          email: "Invalid email address",
          phone: "Phone must be a valid Egyptian mobile number",
        }),
        ...auth,
        404: fail("Account was deleted", "User not found"),
        409: fail("Email belongs to another account", "Email already exists"),
      },
    },
  },

  "/users/profile/changePassword": {
    patch: {
      tags,
      summary: "Change my password",
      description:
        "Returns a new access token and a new `refresh_token` cookie (old tokens stop working).",
      security: bearer,
      requestBody: jsonBody(
        {
          type: "object",
          required: ["currentPassword", "newPassword", "confirmNewPassword"],
          properties: {
            currentPassword: { type: "string" },
            newPassword: { type: "string", minLength: 8, maxLength: 20, description: "Must contain a letter and a number" },
            confirmNewPassword: { type: "string" },
          },
        },
        { currentPassword: "secret123", newPassword: "newSecret123", confirmNewPassword: "newSecret123" },
      ),
      responses: {
        200: ok("Password changed", "Password changed successfully", { user: ex.user, token: ex.TOKEN }),
        400: fail("Bad input", {
          missing: "Current password is required, New password is required, Confirm new password is required",
          weakPassword: "New password must contain a number",
          length: "New password must be 8-20 characters",
          mismatch: "New passwords do not match",
          wrongCurrent: "Current password is incorrect",
          same: "New password must differ from the current one",
        }),
        ...auth,
      },
    },
  },

  "/users/profile/deleteMe": {
    delete: {
      tags,
      summary: "Delete my account",
      description: "Deletes the account and everything that belongs to it. Asks for the password.",
      security: bearer,
      requestBody: jsonBody(
        { type: "object", required: ["currentPassword"], properties: { currentPassword: { type: "string" } } },
        { currentPassword: "secret123" },
      ),
      responses: {
        204: noContent("Account deleted (no body)"),
        400: fail("Bad input", {
          missing: "Please provide your current password",
          wrongPassword: "Current password is incorrect",
        }),
        ...auth,
        404: fail("Account already deleted", "User not found"),
      },
    },
  },

  "/users/profile/picture": {
    post: {
      tags,
      summary: "Upload / replace my profile picture",
      description: "JPEG, PNG or WebP, max 5 MB. The old picture is removed.",
      security: bearer,
      requestBody: multipartBody({
        type: "object",
        required: ["profilePicture"],
        properties: { profilePicture: { type: "string", format: "binary" } },
      }),
      responses: {
        200: ok("Picture saved", "Profile picture uploaded successfully", {
          user: { ...ex.user, profilePicture: "https://res.cloudinary.com/demo/image/upload/f_auto,q_auto/profile_pictures/p1" },
        }),
        400: fail("Bad file", {
          missing: "Profile picture is required",
          type: "Only JPEG, PNG, and WebP images are allowed",
          wrongField: "Unexpected file field",
        }),
        ...auth,
        413: fail("File bigger than 5 MB", "File too large"),
        500: fail("Cloudinary upload failed", "Internal Server Error"),
      },
    },
    delete: {
      tags,
      summary: "Remove my profile picture",
      security: bearer,
      responses: {
        204: noContent("Picture removed (no body)"),
        400: fail("Nothing to remove", "No profile picture to delete"),
        ...auth,
        500: fail("Cloudinary delete failed", "Internal Server Error"),
      },
    },
  },
};
