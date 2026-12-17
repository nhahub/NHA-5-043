// The upload middlewares are multer instances, so they are tested by sending real
// multipart requests through a tiny Express app.
const express = require("express");
const request = require("supertest");

const upload = require("../../../src/middlewares/upload.middleware");
const uploadReceipt = require("../../../src/middlewares/receiptUpload.middleware");
const errorHandler = require("../../../src/middlewares/errorHandler.middleware");

const PNG = Buffer.from("fake png bytes");

function appWith(middleware) {
  const app = express();
  app.post("/upload", middleware, (req, res) => {
    const files = req.file ? [req.file] : req.files;
    res.json({ files: files.map((f) => ({ field: f.fieldname, type: f.mimetype, size: f.size })) });
  });
  app.use(errorHandler);
  return app;
}

describe("upload.single (images)", () => {
  const app = appWith(upload.single("profilePicture"));

  test.each([
    ["photo.jpg", "image/jpeg"],
    ["photo.png", "image/png"],
    ["photo.webp", "image/webp"],
  ])("accepts %s", async (filename, contentType) => {
    const res = await request(app).post("/upload").attach("profilePicture", PNG, { filename, contentType });

    expect(res.status).toBe(200);
    expect(res.body.files).toEqual([{ field: "profilePicture", type: contentType, size: PNG.length }]);
  });

  test("rejects other file types", async () => {
    const res = await request(app)
      .post("/upload")
      .attach("profilePicture", PNG, { filename: "doc.pdf", contentType: "application/pdf" });

    expect(res.status).toBe(400);
    expect(res.body.error.message).toBe("Only JPEG, PNG, and WebP images are allowed");
  });

  test("rejects files over 5 MB with 413", async () => {
    const big = Buffer.alloc(5 * 1024 * 1024 + 1);
    const res = await request(app)
      .post("/upload")
      .attach("profilePicture", big, { filename: "big.png", contentType: "image/png" });

    expect(res.status).toBe(413);
  });
});

describe("upload.venuePhotos", () => {
  const app = appWith(upload.venuePhotos());
  const png = (name) => ({ filename: name, contentType: "image/png" });

  test("puts the image and images fields into one req.files list", async () => {
    const res = await request(app)
      .post("/upload")
      .attach("image", PNG, png("cover.png"))
      .attach("images", PNG, png("a.png"))
      .attach("images", PNG, png("b.png"));

    expect(res.status).toBe(200);
    expect(res.body.files.map((f) => f.field)).toEqual(["image", "images", "images"]);
  });

  test("works with no files at all", async () => {
    const res = await request(app).post("/upload").field("name", "x");

    expect(res.status).toBe(200);
    expect(res.body.files).toEqual([]);
  });

  test("rejects more than 10 photos in images", async () => {
    let req = request(app).post("/upload");
    for (let i = 0; i < 11; i++) req = req.attach("images", PNG, png(`${i}.png`));

    const res = await req;

    expect(res.status).toBe(400);
    expect(res.body.error.message).toBe("A stadium can have up to 10 photos");
  });

  test("rejects 11 photos split across image and images", async () => {
    let req = request(app).post("/upload").attach("image", PNG, png("cover.png"));
    for (let i = 0; i < 10; i++) req = req.attach("images", PNG, png(`${i}.png`));

    const res = await req;

    expect(res.status).toBe(400);
    expect(res.body.error.message).toBe("A stadium can have up to 10 photos");
  });

  test("rejects a file in an unexpected field", async () => {
    const res = await request(app).post("/upload").attach("photo", PNG, png("x.png"));

    expect(res.status).toBe(400);
    expect(res.body.error.message).toBe("A stadium can have up to 10 photos");
  });

  test("passes other upload errors on", async () => {
    const res = await request(app)
      .post("/upload")
      .attach("images", PNG, { filename: "x.gif", contentType: "image/gif" });

    expect(res.status).toBe(400);
    expect(res.body.error.message).toBe("Only JPEG, PNG, and WebP images are allowed");
  });
});

describe("uploadReceipt", () => {
  const app = appWith(uploadReceipt.single("receipt"));

  test.each([
    ["receipt.jpg", "image/jpeg"],
    ["receipt.png", "image/png"],
    ["receipt.pdf", "application/pdf"],
  ])("accepts %s", async (filename, contentType) => {
    const res = await request(app).post("/upload").attach("receipt", PNG, { filename, contentType });

    expect(res.status).toBe(200);
    expect(res.body.files[0]).toMatchObject({ field: "receipt", type: contentType });
  });

  test("rejects other file types", async () => {
    const res = await request(app)
      .post("/upload")
      .attach("receipt", PNG, { filename: "r.webp", contentType: "image/webp" });

    expect(res.status).toBe(400);
    expect(res.body.error.message).toBe("Receipt must be a JPG, PNG or PDF");
  });

  test("rejects receipts over 10 MB with 413", async () => {
    const big = Buffer.alloc(10 * 1024 * 1024 + 1);
    const res = await request(app)
      .post("/upload")
      .attach("receipt", big, { filename: "r.pdf", contentType: "application/pdf" });

    expect(res.status).toBe(413);
  });
});
