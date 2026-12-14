// Funzioni di sicurezza per hashare le password e creare i token di sessione

const crypto = require('node:crypto');

// Trasforma la password in una stringa sicura usando scrypt e un salt casuale
function hashPassword(password) {
  if (!password || typeof password !== 'string') {
    throw new Error('Password non valida per l’hashing.');
  }
  const salt = crypto.randomBytes(16).toString('hex');
  const derivedKey = crypto.scryptSync(password, salt, 64);
  return `${salt}:${derivedKey.toString('hex')}`;
}

// Controlla se la password inserita corrisponde all'hash salvato
function verifyPassword(password, storedHash) {
  if (!password || !storedHash || typeof storedHash !== 'string') return false;
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, key] = parts;
  try {
    const keyBuffer = Buffer.from(key, 'hex');
    const derivedBuffer = crypto.scryptSync(password, salt, 64);
    if (keyBuffer.length !== derivedBuffer.length) return false;
    return crypto.timingSafeEqual(keyBuffer, derivedBuffer);
  } catch (_e) {
    return false;
  }
}

// Genera un token casuale per la sessione admin
function generateSessionToken() {
  return crypto.randomBytes(32).toString('hex');
}

module.exports = {
  hashPassword,
  verifyPassword,
  generateSessionToken,
};
