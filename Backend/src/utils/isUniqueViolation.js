const isUniqueViolation = (error) =>
  (error?.sqlState ?? error?.cause?.sqlState) === "23505";

module.exports = { isUniqueViolation };
