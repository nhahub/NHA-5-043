const path = require("path");
const fs = require("fs");
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const compression = require("compression");
const cookieParser = require("cookie-parser");
const swaggerUi = require("swagger-ui-express");
require("dotenv").config();

const swaggerSpec = require("./docs/swagger");

const { i18nMiddleware } = require("./config/i18n");
const AppError = require("./utils/appError");
const notFound = require("./middlewares/notFound.middleware");
const errorHandler = require("./middlewares/errorHandler.middleware");
const authRouter = require("./routes/auth.route");
const venueRoutes = require("./routes/venue.route");
const bookingRoutes = require("./routes/booking.route");
const userRoutes = require("./routes/user.route");
const ownerRoutes = require("./routes/owner.route");
const adminRoutes = require("./routes/admin.route");
const favoriteRoutes = require("./routes/favorite.route");
const reviewRoutes = require("./routes/review.route");
const contactRoutes = require("./routes/contact.route");

const app = express();

app.get("/api/v1/docs.json", (req, res) => res.json(swaggerSpec));
app.use(
  "/api/v1/docs",
  swaggerUi.serve,
  swaggerUi.setup(swaggerSpec, {
    customSiteTitle: "El3abha API docs",
    swaggerOptions: { persistAuthorization: true, withCredentials: true },
  }),
);

app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        "img-src": [
          "'self'",
          "data:",
          "blob:",
          "https://res.cloudinary.com",
          "https://images.unsplash.com",
          "https://picsum.photos",
          "https://fastly.picsum.photos",
        ],
        "frame-src": [
          "'self'",
          "https://maps.google.com",
          "https://www.google.com",
        ],
      },
    },
  }),
);

app.set("trust proxy", 3);

const allowedOrigins = [
  "https://el3abha.apidog.io",
  "http://localhost:3000",
  "http://localhost:5173",
  "http://localhost:5000",
  "https://el3abha.onrender.com",
  "http://el3abha.onrender.com",
  process.env.CLIENT_URL,
].filter(Boolean);

const corsOptions = {
  origin: (origin, cb) => {
    if (!origin || allowedOrigins.includes(origin)) return cb(null, true);
    cb(new AppError("common.corsBlocked", 403));
  },
  credentials: true,
};

// Reads the language (?lng=, "lang" cookie, Accept-Language) and gives every
// request req.t() and req.language. It comes first so even CORS errors are translated.
app.use(i18nMiddleware);

// Sends JSON compressed (brotli or gzip, whichever the browser accepts) when it is
// over 1 KB. A page of venues shrinks to a small part of its size.
app.use(compression());

app.use(cors(corsOptions));

app.use(express.json());
app.use(cookieParser());

app.get("/api/v1/health", (req, res) => res.status(200).send("Home"));

app.use("/api/v1/auth", authRouter);
app.use("/api/v1/venues", venueRoutes);
app.use("/api/v1/bookings", bookingRoutes);
app.use("/api/v1/users", userRoutes);
app.use("/api/v1/owners", ownerRoutes);
app.use("/api/v1/admins", adminRoutes);
app.use("/api/v1/favorites", favoriteRoutes);
app.use("/api/v1/reviews", reviewRoutes);
app.use("/api/v1/contact", contactRoutes);

const clientDist = path.join(__dirname, "..", "..", "Frontend", "dist");
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get(/^\/(?!api\/).*/, (req, res) =>
    res.sendFile(path.join(clientDist, "index.html")),
  );
}

app.use(notFound);

app.use(errorHandler);

module.exports = app;
