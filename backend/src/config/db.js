// Gestione database: usa MongoDB se disponibile, altrimenti salva su un file JSON locale

const fs = require('fs');
const path = require('path');
const { MongoClient } = require('mongodb');
const seedData = require('../data/seedData');

const LOCAL_STORE_PATH = path.resolve(__dirname, '..', '..', 'data-store.json');

let mongoClient = null;
let mongoDb = null;
let storageMode = 'uninitialized'; // 'mongodb' o 'local-fallback'
let memoryStore = null;
let isTestMode = false;

// Carica in memoria il file JSON locale (o lo crea dai dati iniziali)
function loadLocalStore() {
  if (memoryStore) {
    return memoryStore;
  }
  try {
    if (!isTestMode && fs.existsSync(LOCAL_STORE_PATH)) {
      const raw = fs.readFileSync(LOCAL_STORE_PATH, 'utf8');
      memoryStore = JSON.parse(raw);
      return memoryStore;
    }
  } catch (err) {
    console.warn('Warning: could not read local store, initializing from seed data.', err.message);
  }
  memoryStore = JSON.parse(JSON.stringify(seedData));
  saveLocalStore();
  return memoryStore;
}

function saveLocalStore() {
  if (!memoryStore || isTestMode) return;
  try {
    fs.writeFileSync(LOCAL_STORE_PATH, JSON.stringify(memoryStore, null, 2), 'utf8');
  } catch (err) {
    console.warn('Warning: unable to persist local store to disk:', err.message);
  }
}

// Prova a connettersi a MongoDB; se non risponde attiva il fallback JSON
async function initDatabase() {
  if (storageMode !== 'uninitialized') {
    return {
      mode: storageMode,
      dbName: process.env.MONGODB_DB || 'evigdog_db',
    };
  }

  const mongoUri = process.env.MONGODB_URI;
  const mongoDbName = process.env.MONGODB_DB || 'evigdog_db';

  if (mongoUri && process.env.FORCE_LOCAL_STORE !== 'true') {
    try {
      mongoClient = new MongoClient(mongoUri, {
        ignoreUndefined: true,
        serverSelectionTimeoutMS: 10000,
      });
      await mongoClient.connect();
      mongoDb = mongoClient.db(mongoDbName);
      storageMode = 'mongodb';

      await seedMongoIfNeeded(mongoDb);
      console.log(`[DB] Connected to MongoDB (${mongoDbName})`);
      return { mode: storageMode, dbName: mongoDbName };
    } catch (err) {
      console.warn(
        `[DB] MongoDB unavailable (${err.message}). Activating resilient local-fallback store.`
      );
      if (mongoClient) {
        try {
          await mongoClient.close();
        } catch (_e) {}
        mongoClient = null;
        mongoDb = null;
      }
    }
  }

  storageMode = 'local-fallback';
  loadLocalStore();
  console.log('[DB] Initialized in local-fallback mode');
  return { mode: storageMode, dbName: 'local-json-store' };
}

// Se le collezioni su MongoDB sono vuote, le riempie con i dati iniziali
async function seedMongoIfNeeded(db) {
  const collectionsToSeed = ['projects', 'services', 'team', 'faqs', 'contacts', 'newsletter'];
  const seedTasks = collectionsToSeed.map(async (name) => {
    const col = db.collection(name);
    const count = await col.countDocuments();
    if (count === 0 && Array.isArray(seedData[name]) && seedData[name].length > 0) {
      await col.insertMany(seedData[name].map((item) => ({ ...item })));
    }
  });

  const settingsCol = db.collection('settings');
  seedTasks.push(
    settingsCol.findOne({ key: 'site_settings' }).then((existing) => {
      if (!existing) {
        return settingsCol.insertOne({ key: 'site_settings', ...seedData.settings });
      }
    })
  );

  await Promise.all(seedTasks);
}

// Legge tutti gli elementi di una collezione (escludendo _id di Mongo)
async function getItems(collectionName, filter = {}) {
  await initDatabase();

  if (storageMode === 'mongodb' && mongoDb) {
    return mongoDb
      .collection(collectionName)
      .find(filter, { projection: { _id: 0 } })
      .toArray();
  }

  const store = loadLocalStore();
  const list = store[collectionName] || [];
  return list.filter((item) =>
    Object.entries(filter).every(([k, v]) => v === undefined || item[k] === v)
  );
}

async function insertItem(collectionName, payload) {
  await initDatabase();
  const doc = { ...payload };

  if (storageMode === 'mongodb' && mongoDb) {
    await mongoDb.collection(collectionName).insertOne({ ...doc });
    return doc;
  }

  const store = loadLocalStore();
  if (!Array.isArray(store[collectionName])) {
    store[collectionName] = [];
  }
  store[collectionName].unshift(doc);
  saveLocalStore();
  return doc;
}

async function updateItemById(collectionName, id, updates) {
  await initDatabase();

  if (storageMode === 'mongodb' && mongoDb) {
    const result = await mongoDb
      .collection(collectionName)
      .findOneAndUpdate(
        { id },
        { $set: updates },
        { returnDocument: 'after', projection: { _id: 0 } }
      );
    return result || null;
  }

  const store = loadLocalStore();
  const list = store[collectionName] || [];
  const idx = list.findIndex((item) => item.id === id);
  if (idx === -1) return null;
  list[idx] = { ...list[idx], ...updates };
  saveLocalStore();
  return list[idx];
}

async function deleteItemById(collectionName, id) {
  await initDatabase();

  if (storageMode === 'mongodb' && mongoDb) {
    const res = await mongoDb.collection(collectionName).deleteOne({ id });
    return res.deletedCount > 0;
  }

  const store = loadLocalStore();
  const list = store[collectionName] || [];
  const initialLen = list.length;
  store[collectionName] = list.filter((item) => item.id !== id);
  const removed = store[collectionName].length < initialLen;
  if (removed) saveLocalStore();
  return removed;
}

async function getSiteSettings() {
  await initDatabase();

  if (storageMode === 'mongodb' && mongoDb) {
    const doc = await mongoDb
      .collection('settings')
      .findOne({ key: 'site_settings' }, { projection: { _id: 0, key: 0 } });
    return doc || { maintenanceMode: false, updatedAt: new Date().toISOString() };
  }

  const store = loadLocalStore();
  return store.settings || { maintenanceMode: false, updatedAt: new Date().toISOString() };
}

async function updateSiteSettings(newSettings) {
  await initDatabase();
  const updated = {
    maintenanceMode: Boolean(newSettings.maintenanceMode),
    updatedAt: new Date().toISOString(),
  };

  if (storageMode === 'mongodb' && mongoDb) {
    await mongoDb
      .collection('settings')
      .updateOne({ key: 'site_settings' }, { $set: updated }, { upsert: true });
    return updated;
  }

  const store = loadLocalStore();
  store.settings = updated;
  saveLocalStore();
  return updated;
}

function getDbDiagnostics() {
  return {
    mode: storageMode,
    connected: storageMode === 'mongodb' || storageMode === 'local-fallback',
  };
}

// Reimposta i dati solo in RAM per eseguire i test automatici
function resetStoreForTests() {
  isTestMode = true;
  storageMode = 'local-fallback';
  memoryStore = JSON.parse(JSON.stringify(seedData));
}

async function closeDatabase() {
  if (mongoClient) {
    await mongoClient.close();
    mongoClient = null;
    mongoDb = null;
    storageMode = 'uninitialized';
  }
}

module.exports = {
  initDatabase,
  getItems,
  insertItem,
  updateItemById,
  deleteItemById,
  getSiteSettings,
  updateSiteSettings,
  getDbDiagnostics,
  resetStoreForTests,
  closeDatabase,
};
