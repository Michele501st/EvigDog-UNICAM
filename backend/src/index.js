// Punto di avvio del server: carica le variabili d'ambiente, collega il database e accende Express

const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '..', '..', '.env') });

const { createApp } = require('./app');
const { initDatabase, closeDatabase } = require('./config/db');

const PORT = Number(process.env.PORT) || 3000;

async function startServer() {
  try {
    const dbInfo = await initDatabase();
    const app = createApp();

    const server = app.listen(PORT, () => {
      console.log(
        `[EvigDog Studio] Server attivo su http://localhost:${PORT} (DB mode: ${dbInfo.mode})`
      );
    });

    // Chiude in modo pulito server e DB quando il processo viene fermato
    const shutdown = async () => {
      console.log('\n[EvigDog Studio] Arresto del server in corso...');
      server.close(async () => {
        await closeDatabase();
        process.exit(0);
      });
    };

    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
  } catch (error) {
    console.error('[EvigDog Studio] Errore fatale all’avvio del server:', error);
    process.exit(1);
  }
}

startServer();
