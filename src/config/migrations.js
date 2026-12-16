export function migrate(db) {
  const migration = db.transaction(() => {
    const version = db.pragma('user_version', { simple: true });

    if (version > 1) {
      throw new Error('Непідтримувана версія бази даних.');
    }

    if (version === 1) {
      return;
    }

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

      PRAGMA user_version = 1;
    `);
  });

  migration.immediate();
}
