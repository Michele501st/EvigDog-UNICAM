// Rotte di sistema: stato del server, memoria RAM e modalità manutenzione

const express = require('express');
const os = require('os');
const {
  getSiteSettings,
  updateSiteSettings,
  getDbDiagnostics,
} = require('../config/db');
const { requireAuth } = require('../middleware/adminAuth');

const router = express.Router();

// Restituisce i dati del container e del database per il controllo nella dashboard
router.get('/health', async (_req, res) => {
  try {
    const settings = await getSiteSettings();
    const dbDiag = getDbDiagnostics();

    res.json({
      status: 'ok',
      service: 'evigdog-studio-backend',
      hostname: os.hostname(),
      platform: `${os.type()} ${os.release()} (${os.arch()})`,
      uptimeSeconds: Math.round(process.uptime()),
      memoryMB: {
        rss: Math.round(process.memoryUsage().rss / 1024 / 1024),
        totalSystem: Math.round(os.totalmem() / 1024 / 1024),
      },
      database: dbDiag,
      maintenanceMode: Boolean(settings.maintenanceMode),
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    res.status(500).json({ status: 'error', error: error.message });
  }
});

// Controlla se la modalità manutenzione è attiva
router.get('/status', async (_req, res) => {
  try {
    const settings = await getSiteSettings();
    res.json({
      maintenanceMode: Boolean(settings.maintenanceMode),
      updatedAt: settings.updatedAt,
    });
  } catch (error) {
    res.status(500).json({ error: 'Impossibile verificare lo stato del servizio.' });
  }
});

// Attiva o disattiva la modalità manutenzione (solo admin)
router.post('/status', requireAuth, async (req, res) => {
  const { maintenanceMode } = req.body || {};

  if (typeof maintenanceMode !== 'boolean') {
    return res.status(400).json({
      error: 'Il parametro booleano maintenanceMode è obbligatorio.',
    });
  }

  try {
    const updated = await updateSiteSettings({ maintenanceMode });
    return res.json(updated);
  } catch (error) {
    console.error('[API] Failed to update maintenance status:', error);
    return res.status(500).json({ error: 'Impossibile aggiornare la modalità manutenzione.' });
  }
});

module.exports = router;
