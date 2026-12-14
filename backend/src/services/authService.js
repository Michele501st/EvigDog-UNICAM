// Logica per login, sessioni, modifica profilo e gestione utenti admin/SuperAdmin

const crypto = require('node:crypto');
const db = require('../config/db');
const { hashPassword, verifyPassword, generateSessionToken } = require('../utils/security');

// Sessioni attive salvate in memoria: token -> dati utente e ultima attività
const activeSessions = new Map();
const SESSION_TTL_MS = 24 * 60 * 60 * 1000;
const ALLOWED_ROLES = ['admin', 'superadmin'];

// Restituisce i dati dell'utente senza esporre l'hash della password
function toPublicUser(user, includeTimestamps = false) {
  const safe = { id: user.id, username: user.username, role: user.role };
  if (includeTimestamps) {
    safe.createdAt = user.createdAt;
    safe.updatedAt = user.updatedAt;
  }
  return safe;
}

// Controlla lunghezza minima e che lo username non sia già preso
function validateUsername(rawUsername, users, excludeUserId = null) {
  const clean = String(rawUsername || '').trim();
  if (clean.length < 3) {
    throw new Error('Lo username deve contenere almeno 3 caratteri.');
  }
  const duplicate = users.find(
    (u) => u.id !== excludeUserId && u.username.toLowerCase() === clean.toLowerCase()
  );
  if (duplicate) {
    throw new Error(
      excludeUserId ? 'Questo username è già in uso da un altro utente.' : 'Questo username è già in uso.'
    );
  }
  return clean;
}

function validatePassword(password) {
  if (!password || String(password).length < 6) {
    throw new Error('La password deve contenere almeno 6 caratteri.');
  }
}

// Se non ci sono utenti nel DB, crea il primo account SuperAdmin di default
async function ensureSuperAdminSeed() {
  const users = await db.getItems('users');
  if (users.length > 0) return;

  const username = (process.env.INITIAL_ADMIN_USERNAME || 'admin').trim();
  const password =
    process.env.INITIAL_ADMIN_PASSWORD ||
    process.env.ADMIN_SECRET_CODE ||
    process.env.ADMIN_ACCESS_CODE ||
    'evigdog2026';

  const now = new Date().toISOString();
  const initialSuperAdmin = {
    id: `usr-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`,
    username,
    passwordHash: hashPassword(password),
    role: 'superadmin',
    createdAt: now,
    updatedAt: now,
  };
  await db.insertItem('users', initialSuperAdmin);
  console.log(`[Auth] Initial SuperAdmin created: username="${initialSuperAdmin.username}"`);
}

// Verifica le credenziali e crea un nuovo token di sessione
async function login(username, password) {
  if (!username || !password) {
    throw new Error('Username e password sono obbligatori.');
  }

  await ensureSuperAdminSeed();
  const users = await db.getItems('users');
  const cleanName = String(username).trim().toLowerCase();
  const user = users.find((u) => u.username.toLowerCase() === cleanName);

  if (!user || !verifyPassword(password, user.passwordHash)) {
    throw new Error('Credenziali non valide. Verifica username e password.');
  }

  const token = generateSessionToken();
  const now = Date.now();
  activeSessions.set(token, {
    userId: user.id,
    username: user.username,
    role: user.role,
    createdAt: now,
    lastActivity: now,
  });

  return { token, user: toPublicUser(user) };
}

// Controlla se il token è valido e non scaduto, poi aggiorna i dati dall'utente nel DB
async function getSessionUser(token) {
  if (!token || typeof token !== 'string') return null;
  const session = activeSessions.get(token);
  if (!session) return null;

  if (Date.now() - session.lastActivity > SESSION_TTL_MS) {
    activeSessions.delete(token);
    return null;
  }

  session.lastActivity = Date.now();

  const users = await db.getItems('users');
  const user = users.find((u) => u.id === session.userId);
  if (!user) {
    activeSessions.delete(token);
    return null;
  }

  session.username = user.username;
  session.role = user.role;
  return toPublicUser(user);
}

function logout(token) {
  if (token) activeSessions.delete(token);
}

// Aggiorna username e/o password dell'utente loggato
async function updateProfile(userId, { newUsername, currentPassword, newPassword }) {
  const users = await db.getItems('users');
  const user = users.find((u) => u.id === userId);
  if (!user) {
    throw new Error('Utente non trovato.');
  }

  const updates = { updatedAt: new Date().toISOString() };

  if (newUsername && newUsername.trim()) {
    updates.username = validateUsername(newUsername, users, userId);
  }

  if (newPassword) {
    if (!currentPassword) {
      throw new Error('Inserisci la password attuale per confermare la nuova password.');
    }
    if (!verifyPassword(currentPassword, user.passwordHash)) {
      throw new Error('La password attuale inserita non è corretta.');
    }
    validatePassword(newPassword);
    updates.passwordHash = hashPassword(newPassword);
  }

  const updatedUser = await db.updateItemById('users', userId, updates);

  if (updates.username) {
    for (const session of activeSessions.values()) {
      if (session.userId === userId) session.username = updates.username;
    }
  }

  return toPublicUser(updatedUser);
}

async function listUsers() {
  await ensureSuperAdminSeed();
  const users = await db.getItems('users');
  return users.map((u) => toPublicUser(u, true));
}

async function createUser({ username, password, role = 'admin' }) {
  if (!username || !password) {
    throw new Error('Username e password sono obbligatori per il nuovo account.');
  }

  const users = await db.getItems('users');
  const cleanUsername = validateUsername(username, users);
  validatePassword(password);

  const now = new Date().toISOString();
  const newUser = {
    id: `usr-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`,
    username: cleanUsername,
    passwordHash: hashPassword(password),
    role: ALLOWED_ROLES.includes(role) ? role : 'admin',
    createdAt: now,
    updatedAt: now,
  };

  await db.insertItem('users', newUser);
  return toPublicUser(newUser, true);
}

// Elimina un utente evitando auto-eliminazione o rimozione dell'unico SuperAdmin
async function deleteUser(targetUserId, currentUserId) {
  if (targetUserId === currentUserId) {
    throw new Error('Non puoi eliminare il tuo stesso account.');
  }

  const users = await db.getItems('users');
  const target = users.find((u) => u.id === targetUserId);
  if (!target) {
    throw new Error('Utente da eliminare non trovato.');
  }

  if (target.role === 'superadmin') {
    const superAdmins = users.filter((u) => u.role === 'superadmin');
    if (superAdmins.length <= 1) {
      throw new Error('Impossibile eliminare l’unico SuperAdmin del sistema.');
    }
  }

  const deleted = await db.deleteItemById('users', targetUserId);

  // Scollega subito l'utente eliminato se aveva una sessione aperta
  for (const [token, session] of activeSessions.entries()) {
    if (session.userId === targetUserId) activeSessions.delete(token);
  }

  return deleted;
}

// Svuota le sessioni in memoria (usata solo nei test)
function resetSessionsForTests() {
  activeSessions.clear();
}

module.exports = {
  ensureSuperAdminSeed,
  login,
  logout,
  getSessionUser,
  updateProfile,
  listUsers,
  createUser,
  deleteUser,
  resetSessionsForTests,
};
