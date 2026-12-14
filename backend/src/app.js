// Configurazione dell'app Express: middleware, rotte API e file statici del frontend

const path = require('path');
const express = require('express');
const cors = require('cors');

const contentRoutes = require('./routes/contentRoutes');
const contactRoutes = require('./routes/contactRoutes');
const systemRoutes = require('./routes/systemRoutes');
const authRoutes = require('./routes/authRoutes');

function createApp() {
  const app = express();

  app.use(cors());
  app.use(express.json());

  app.use('/api', systemRoutes);
  app.use('/api', contentRoutes);
  app.use('/api', contactRoutes);
  app.use('/api', authRoutes);

  // Serve i file del frontend quando giriamo in locale o su Render senza Nginx
  const frontendPath = path.resolve(__dirname, '..', '..', 'frontend');
  app.use(express.static(frontendPath));

  // Risposta 404 in JSON per chiamate API inesistenti
  app.use('/api/*', (_req, res) => {
    res.status(404).json({ error: 'Endpoint API non trovato.' });
  });

  return app;
}

module.exports = { createApp };
