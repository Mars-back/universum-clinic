import { mkdirSync } from 'node:fs';
import Database from 'better-sqlite3';
import { log } from '../logging/logger.js';

const isTest = process.env.NODE_ENV === 'test';

let db;

log('database', 'initialization.started');

try {
  if (!isTest) {
    mkdirSync('data', { recursive: true });
  }

  db = new Database(isTest ? ':memory:' : 'data/clinic.db', {
    timeout: 100,
  });

  db.pragma('foreign_keys = ON');

  db.exec(`
    CREATE TABLE IF NOT EXISTS patients (
      id INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      phone TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS doctors (
      id INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      specialization TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS appointments (
      id INTEGER PRIMARY KEY,
      patient_id INTEGER NOT NULL REFERENCES patients(id),
      doctor_id INTEGER NOT NULL REFERENCES doctors(id),
      date TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS idempotency_records (
      operation TEXT NOT NULL,
      request_key TEXT NOT NULL,
      request_hash TEXT NOT NULL,
      response_json TEXT NOT NULL,
      PRIMARY KEY (operation, request_key)
    );
  `);

  db.prepare('SELECT 1').get();

  log('database', 'initialization.completed');
} catch (error) {
  log('database', 'initialization.failed', {
    code: error.code ?? 'DATABASE_ERROR',
  });

  if (db?.open) {
    db.close();
  }

  throw error;
}

export default db;
