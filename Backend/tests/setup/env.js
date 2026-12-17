// Test values for every variable the code reads. They are set before any source file is loaded,
// and dotenv never overrides a variable that is already set, so a local .env cannot leak into tests.
process.env.TZ = "UTC";
process.env.NODE_ENV = "test";
process.env.DOTENV_CONFIG_QUIET = "true";
process.env.PORT = "5999";
process.env.DATABASE_URL = "postgresql://test:test@localhost:5432/el3abha_test";
process.env.JWT_ACCESS_SECRET = "test-access-secret";
process.env.JWT_REFRESH_SECRET = "test-refresh-secret";
process.env.JWT_ACCESS_EXPIRES_MINUTES = "15m";
process.env.JWT_REFRESH_EXPIRES_DAYS = "30";
process.env.CLOUDINARY_CLOUD_NAME = "test-cloud";
process.env.CLOUDINARY_API_KEY = "test-key";
process.env.CLOUDINARY_API_SECRET = "test-secret";
process.env.RESEND_API_KEY = "re_test";
process.env.SUPPORT_EMAIL = "";
process.env.CLIENT_URL = "";
