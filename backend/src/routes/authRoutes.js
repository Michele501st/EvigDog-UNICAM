// Rotte per login, profilo personale e gestione utenti riservata al SuperAdmin

const express = require('express');
const authService = require('../services/authService');
const { extractToken, requireAuth, requireSuperAdmin } = require('../middleware/adminAuth');

const router = express.Router();

router.post('/auth/login', async (req, res) => {
  try {
    const { username, password } = req.body || {};
    const result = await authService.login(username, password);
    return res.json(result);
  } catch (err) {
    return res.status(401).json({ error: err.message });
  }
});

router.get('/auth/me', requireAuth, async (req, res) => {
  return res.json({ user: req.user });
});

router.post('/auth/logout', (req, res) => {
  authService.logout(extractToken(req));
  return res.json({ success: true, message: 'Disconnesso con successo.' });
});

router.put('/auth/profile', requireAuth, async (req, res) => {
  try {
    const { newUsername, currentPassword, newPassword } = req.body || {};
    const updated = await authService.updateProfile(req.user.id, {
      newUsername,
      currentPassword,
      newPassword,
    });
    return res.json({
      success: true,
      message: 'Profilo aggiornato con successo.',
      user: updated,
    });
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }
});

// Da qui in poi le rotte sono accessibili solo al SuperAdmin
router.get('/admin/users', requireAuth, requireSuperAdmin, async (_req, res) => {
  try {
    const users = await authService.listUsers();
    return res.json({ users });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.post('/admin/users', requireAuth, requireSuperAdmin, async (req, res) => {
  try {
    const { username, password, role } = req.body || {};
    const newUser = await authService.createUser({ username, password, role });
    return res.status(201).json({
      success: true,
      message: 'Nuovo utente creato con successo.',
      user: newUser,
    });
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }
});

router.delete('/admin/users/:id', requireAuth, requireSuperAdmin, async (req, res) => {
  try {
    const deleted = await authService.deleteUser(req.params.id, req.user.id);
    if (!deleted) {
      return res.status(404).json({ error: 'Utente non trovato.' });
    }
    return res.json({ success: true, message: 'Utente eliminato con successo.' });
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }
});

module.exports = router;
