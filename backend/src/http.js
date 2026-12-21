function validateUserInput(body) {
  const { name, email } = body || {};

  if (typeof name !== "string" || typeof email !== "string" ||
      !name.trim() || !email.trim() || name.length > 255 || email.length > 255) {
    return "name and email must be non-empty strings of at most 255 characters";
  }

  return null;
}

function sendInternalError(res, message, error) {
  console.error(`${message}:`, error.message);
  return res.status(500).json({ error: "Unable to process request" });
}

module.exports = { validateUserInput, sendInternalError };
