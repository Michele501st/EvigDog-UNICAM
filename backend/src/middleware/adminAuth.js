// Middleware di controllo accessi per le rotte admin e SuperAdmin

const authService = require('../services/authService');

// Prende il token dall'header Authorization: Bearer <token>
function extractToken(req) {
  const authHeader = req.headers['authorization'];
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  return null;
}

// Controlla se l'utente ha una sessione attiva (o il codice segreto x-admin-code)
async function requireAuth(req, res, next) {
  const token = extractToken(req);

  if (token) {
    const user = await authService.getSessionUser(token);
    if (user) {
      req.user = user;
      return next();
    }
  }

  // Fallback con header x-admin-code per test o client API come Bruno
  const legacyCode = req.headers['x-admin-code'];
  const configuredCode =
    process.env.ADMIN_SECRET_CODE || process.env.ADMIN_ACCESS_CODE || 'evigdog-admin-2026';
  if (legacyCode && legacyCode === configuredCode) {
    req.user = {
      id: 'legacy-admin',
      username: 'admin',
      role: 'superadmin',
    };
    return next();
  }

  return res.status(401).json({
    error: 'Accesso non autorizzato. Effettua il login per accedere.',
  });
}

// Permette il passaggio solo agli utenti con ruolo superadmin
function requireSuperAdmin(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ error: 'Sessione non autenticata.' });
  }

  if (req.user.role !== 'superadmin') {
    return res.status(403).json({
      error: 'Operazione non consentita: permessi di SuperAdmin richiesti.',
    });
  }

  return next();
}

module.exports = {
  extractToken,
  requireAuth,
  requireSuperAdmin,
};
