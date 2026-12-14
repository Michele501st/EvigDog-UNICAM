// Rotte pubbliche in sola lettura per progetti, servizi, team e FAQ

const express = require('express');
const { getItems } = require('../config/db');

const router = express.Router();

// Restituisce i progetti, filtrabili per ?category=... o ?featured=true
router.get('/projects', async (req, res) => {
  try {
    const { category, featured } = req.query;
    const filter = {};
    if (category && category !== 'Tutti') {
      filter.category = String(category);
    }
    if (featured !== undefined) {
      filter.featured = featured === 'true';
    }
    const projects = await getItems('projects', filter);
    res.json(projects);
  } catch (error) {
    console.error('[API] Failed to fetch projects:', error);
    res.status(500).json({ error: 'Impossibile recuperare i progetti del portfolio.' });
  }
});

router.get('/services', async (_req, res) => {
  try {
    const services = await getItems('services');
    res.json(services);
  } catch (error) {
    console.error('[API] Failed to fetch services:', error);
    res.status(500).json({ error: 'Impossibile recuperare i servizi.' });
  }
});

router.get('/team', async (_req, res) => {
  try {
    const team = await getItems('team');
    res.json(team);
  } catch (error) {
    console.error('[API] Failed to fetch team:', error);
    res.status(500).json({ error: 'Impossibile recuperare i membri del team.' });
  }
});

router.get('/faqs', async (_req, res) => {
  try {
    const faqs = await getItems('faqs');
    res.json(faqs);
  } catch (error) {
    console.error('[API] Failed to fetch FAQs:', error);
    res.status(500).json({ error: 'Impossibile recuperare le FAQ.' });
  }
});

module.exports = router;
