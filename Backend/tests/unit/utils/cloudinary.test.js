jest.mock("cloudinary", () => ({
  v2: {
    config: jest.fn(),
    url: jest.fn(),
    uploader: { upload_stream: jest.fn(), destroy: jest.fn() },
  },
}));

const cloudinary = require("cloudinary").v2;
const {
  uploadToCloudinary,
  deleteFromCloudinary,
  getOptimizedImageUrl,
} = require("../../../src/utils/cloudinary");

// Read once at load time, before clearMocks wipes the call history.
const configCalls = [...cloudinary.config.mock.calls];

function fakeUploadStream({ error, result }) {
  const stream = { end: jest.fn() };
  cloudinary.uploader.upload_stream.mockImplementationOnce((options, callback) => {
    stream.end.mockImplementation(() => callback(error, result));
    return stream;
  });
  return stream;
}

test("is configured from the environment", () => {
  expect(configCalls).toEqual([
    [{ cloud_name: "test-cloud", api_key: "test-key", api_secret: "test-secret" }],
  ]);
});

describe("uploadToCloudinary", () => {
  test("streams the buffer into the folder and resolves with the result", async () => {
    const buffer = Buffer.from("image");
    const stream = fakeUploadStream({ result: { public_id: "venues/1", secure_url: "https://x" } });

    await expect(uploadToCloudinary(buffer, "venues")).resolves.toEqual({
      public_id: "venues/1",
      secure_url: "https://x",
    });
    expect(cloudinary.uploader.upload_stream).toHaveBeenCalledWith(
      { folder: "venues", resource_type: "image" },
      expect.any(Function),
    );
    expect(stream.end).toHaveBeenCalledWith(buffer);
  });

  test("rejects when Cloudinary fails", async () => {
    const error = new Error("upload failed");
    fakeUploadStream({ error });

    await expect(uploadToCloudinary(Buffer.from("x"), "venues")).rejects.toBe(error);
  });
});

test("deleteFromCloudinary destroys the image", async () => {
  cloudinary.uploader.destroy.mockResolvedValueOnce({ result: "ok" });

  await expect(deleteFromCloudinary("venues/1")).resolves.toEqual({ result: "ok" });
  expect(cloudinary.uploader.destroy).toHaveBeenCalledWith("venues/1");
});

test("getOptimizedImageUrl asks for a secure, auto-format, auto-quality URL", () => {
  cloudinary.url.mockReturnValueOnce("https://res.cloudinary.com/x");

  expect(getOptimizedImageUrl("venues/1")).toBe("https://res.cloudinary.com/x");
  expect(cloudinary.url).toHaveBeenCalledWith("venues/1", {
    secure: true,
    fetch_format: "auto",
    quality: "auto",
  });
});
