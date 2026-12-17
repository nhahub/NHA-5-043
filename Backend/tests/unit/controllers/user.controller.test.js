jest.mock("../../../src/prismaClient", () => require("../../helpers/mockDb").db);
jest.mock("../../../src/utils/cloudinary", () => ({
  uploadToCloudinary: jest.fn(),
  deleteFromCloudinary: jest.fn(() => Promise.resolve()),
  getOptimizedImageUrl: jest.fn((publicId) => `https://cdn/${publicId}`),
}));

const { db, resetDb, ops } = require("../../helpers/mockDb");
const { mockReq, mockRes, sent, nextError } = require("../../helpers/http");
const cloud = require("../../../src/utils/cloudinary");
const { PUBLIC_USER_FIELDS } = require("../../../src/utils/sanitizeUser");
const users = require("../../../src/controllers/user.controller");

const { User } = db.orm.public;

const profile = {
  id: 5,
  name: "Omar",
  email: "omar@example.com",
  phone: "01012345678",
  role: "PLAYER",
  isActive: true,
  profilePicture: null,
  createdAt: new Date("2026-01-01T00:00:00Z"),
};

beforeEach(resetDb);

async function call(handler, reqParts) {
  const res = mockRes();
  const next = jest.fn();
  await handler(mockReq({ user: { id: 5 }, ...reqParts }), res, next);
  return { ...sent(res), res, error: nextError(next) };
}

describe("getUserProfile", () => {
  test("returns the public profile", async () => {
    User.first.mockResolvedValueOnce({ ...profile, password: "x" });

    const { status, body } = await call(users.getUserProfile);

    expect(User.whereUnique).toHaveBeenCalledWith({ id: 5 });
    expect(User.select).toHaveBeenCalledWith(...PUBLIC_USER_FIELDS);
    expect(status).toBe(200);
    expect(body.data.user).toEqual(profile);
  });

  test("404s when the user is gone", async () => {
    expect((await call(users.getUserProfile)).error).toMatchObject({ statusCode: 404, message: "User not found" });
  });
});

describe("updateUserProfile", () => {
  test("updates name, phone and email", async () => {
    User.update.mockResolvedValueOnce({ ...profile, name: "Ali", phone: "01112345678", email: "ali@example.com" });

    const { status, body } = await call(users.updateUserProfile, {
      body: { name: "Ali", phone: "01112345678", email: "ali@example.com", role: "ADMIN" },
    });

    expect(User.update).toHaveBeenCalledWith({ name: "Ali", phone: "01112345678", email: "ali@example.com" });
    expect(status).toBe(200);
    expect(body.message).toBe("User profile updated successfully");
    expect(body.data.user.name).toBe("Ali");
  });

  test("checks the new email is not taken by someone else", async () => {
    await call(users.updateUserProfile, { body: { email: "ali@example.com" } });

    expect(User.where).toHaveBeenCalledWith({ email: "ali@example.com" });
    expect(ops(User, "where")).toContainEqual({ path: "id.neq", args: [5] });
  });

  test("refuses an email used by another account", async () => {
    User.first.mockResolvedValueOnce({ id: 9 });

    const { error } = await call(users.updateUserProfile, { body: { email: "taken@example.com" } });

    expect(error).toMatchObject({ statusCode: 409, message: "Email already exists" });
    expect(User.update).not.toHaveBeenCalled();
  });

  test("returns the profile unchanged when nothing was sent", async () => {
    User.first.mockResolvedValueOnce(profile);

    const { body } = await call(users.updateUserProfile, { body: {} });

    expect(User.update).not.toHaveBeenCalled();
    expect(body.data.user).toEqual(profile);
  });

  test("404s when the user is gone", async () => {
    User.update.mockResolvedValueOnce(null);

    const { error } = await call(users.updateUserProfile, { body: { name: "Ali" } });

    expect(error).toMatchObject({ statusCode: 404, message: "User not found" });
  });
});

describe("uploadProfilePicture", () => {
  const file = { buffer: Buffer.from("png") };

  test("needs a file", async () => {
    expect((await call(users.uploadProfilePicture)).error).toMatchObject({
      statusCode: 400,
      message: "Profile picture is required",
    });
  });

  test("404s when the user is gone", async () => {
    expect((await call(users.uploadProfilePicture, { file })).error).toMatchObject({ statusCode: 404 });
  });

  test("500s when the upload fails", async () => {
    User.first.mockResolvedValueOnce({ id: 5, profilePicturePublicId: null });
    cloud.uploadToCloudinary.mockRejectedValueOnce(new Error("cloud down"));

    const { error } = await call(users.uploadProfilePicture, { file });

    expect(error).toMatchObject({ statusCode: 500, message: "Failed to upload profile picture" });
    expect(User.update).not.toHaveBeenCalled();
  });

  test("saves the new picture and deletes the old one", async () => {
    User.first.mockResolvedValueOnce({ id: 5, profilePicturePublicId: "profile_pictures/old" });
    cloud.uploadToCloudinary.mockResolvedValueOnce({ public_id: "profile_pictures/new" });
    User.update.mockResolvedValueOnce({ ...profile, profilePicture: "https://cdn/profile_pictures/new" });

    const { status, body } = await call(users.uploadProfilePicture, { file });

    expect(cloud.uploadToCloudinary).toHaveBeenCalledWith(file.buffer, "profile_pictures");
    expect(User.update).toHaveBeenCalledWith({
      profilePicture: "https://cdn/profile_pictures/new",
      profilePicturePublicId: "profile_pictures/new",
    });
    expect(cloud.deleteFromCloudinary).toHaveBeenCalledWith("profile_pictures/old");
    expect(status).toBe(200);
    expect(body.data.user.profilePicture).toBe("https://cdn/profile_pictures/new");
  });

  test("does not delete anything when there was no old picture", async () => {
    User.first.mockResolvedValueOnce({ id: 5, profilePicturePublicId: null });
    cloud.uploadToCloudinary.mockResolvedValueOnce({ public_id: "profile_pictures/new" });

    await call(users.uploadProfilePicture, { file });

    expect(cloud.deleteFromCloudinary).not.toHaveBeenCalled();
  });

  test("deletes the new upload when saving fails", async () => {
    User.first.mockResolvedValueOnce({ id: 5, profilePicturePublicId: "profile_pictures/old" });
    cloud.uploadToCloudinary.mockResolvedValueOnce({ public_id: "profile_pictures/new" });
    User.update.mockRejectedValueOnce(new Error("db down"));

    await expect(call(users.uploadProfilePicture, { file })).rejects.toThrow("db down");

    expect(cloud.deleteFromCloudinary).toHaveBeenCalledWith("profile_pictures/new");
    expect(cloud.deleteFromCloudinary).not.toHaveBeenCalledWith("profile_pictures/old");
  });
});

describe("deleteProfilePicture", () => {
  test("refuses when there is no picture", async () => {
    User.first.mockResolvedValueOnce({ id: 5, profilePicture: null });

    expect((await call(users.deleteProfilePicture)).error).toMatchObject({
      statusCode: 400,
      message: "No profile picture to delete",
    });
  });

  test("500s when Cloudinary fails, keeping the picture", async () => {
    User.first.mockResolvedValueOnce({ id: 5, profilePicture: "https://x", profilePicturePublicId: "pp/5" });
    cloud.deleteFromCloudinary.mockRejectedValueOnce(new Error("cloud down"));

    const { error } = await call(users.deleteProfilePicture);

    expect(error).toMatchObject({ statusCode: 500, message: "Failed to delete profile picture from cloud" });
    expect(User.update).not.toHaveBeenCalled();
  });

  test("removes the picture and sends 204", async () => {
    User.first.mockResolvedValueOnce({ id: 5, profilePicture: "https://x", profilePicturePublicId: "pp/5" });

    const { res } = await call(users.deleteProfilePicture);

    expect(cloud.deleteFromCloudinary).toHaveBeenCalledWith("pp/5");
    expect(User.update).toHaveBeenCalledWith({ profilePicture: null, profilePicturePublicId: null });
    expect(res.status).toHaveBeenCalledWith(204);
  });

  test("clears a picture that has no Cloudinary id", async () => {
    User.first.mockResolvedValueOnce({ id: 5, profilePicture: "https://x", profilePicturePublicId: null });

    const { res } = await call(users.deleteProfilePicture);

    expect(cloud.deleteFromCloudinary).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(204);
  });
});
