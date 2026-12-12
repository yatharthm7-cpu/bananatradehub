// Small HTTP helpers shared by every API route.
const { createHash } = require('node:crypto');

const digest = token => createHash('sha256').update(token).digest('hex');

/** Throw an error that is safe to show to the user. */
const fail = (status, message) => { throw Object.assign(new Error(message), { status }); };

/** Validate a trimmed string field length. */
function field(value, label, min, max) {
  if (typeof value !== 'string' || value.trim().length < min || value.trim().length > max) fail(400, `${label} must be ${min}–${max} characters.`);
  return value.trim();
}

/** Read a 64-character hex cookie value. */
function hexCookie(req, name) {
  return new RegExp(`(?:^|;\\s*)${name}=([a-f0-9]{64})(?:;|$)`).exec(req.headers.cookie || '')?.[1];
}

async function readBody(req, limit = 16384) {
  if (!/^application\/json(?:;|$)/i.test(req.headers['content-type'] || '')) fail(415, 'JSON is required.');
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) fail(413, 'Request too large.');
    chunks.push(chunk);
  }
  let value;
  try { value = JSON.parse(Buffer.concat(chunks, size).toString('utf8')); } catch { fail(400, 'Invalid JSON.'); }
  if (!value || typeof value !== 'object' || Array.isArray(value)) fail(400, 'Invalid request body.');
  return value;
}

function sendJson(res, payload, status = 200) {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(payload));
}

function sendImage(res, bytes, type = 'image/webp', cache = 'private, no-store') {
  res.writeHead(200, { 'Content-Type': type, 'Cache-Control': cache });
  res.end(Buffer.from(bytes));
}

function redirect(res, location) {
  res.writeHead(303, { Location: location, 'Cache-Control': 'no-store' });
  res.end();
}

module.exports = { digest, fail, field, hexCookie, readBody, sendJson, sendImage, redirect };
