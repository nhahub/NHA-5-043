const sendSuccess = (res, data, message = "Success", statusCode = 200, meta) =>
  res.status(statusCode).json({
    success: true,
    message,
    data,
    ...(meta !== undefined && { meta }),
  });

module.exports = { sendSuccess };
