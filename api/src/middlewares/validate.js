// validate.js: Helpers de validação de dados de entrada e padronização de respostas

function sanitizeString(val) {
  if (typeof val !== 'string') return '';
  return val.trim();
}

function sendSuccess(res, data = {}, message = '', statusCode = 200) {
  return res.status(statusCode).json({
    success: true,
    message: message || undefined,
    data
  });
}

function sendError(res, message, statusCode = 400, details = null, code = 'BAD_REQUEST') {
  const payload = {
    success: false,
    error: message,
    code
  };
  if (details) payload.details = details;
  return res.status(statusCode).json(payload);
}

module.exports = {
  sanitizeString,
  sendSuccess,
  sendError
};
