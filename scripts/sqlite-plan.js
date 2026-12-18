import Database from 'better-sqlite3';
import { performance } from 'node:perf_hooks';
import { mkdirSync, writeFileSync } from 'node:fs';
import { migrate } from '../src/config/migrations.js';

const db = new Database(':memory:');

db.pragma('foreign_keys = ON');
migrate(db);

const patient = db.prepare('INSERT INTO patients (name, phone) VALUES (?, ?)');

const doctor = db.prepare('INSERT INTO doctors (name, specialization) VALUES (?, ?)');

const appointment = db.prepare(
  'INSERT INTO appointments (patient_id, doctor_id, date) VALUES (?, ?, ?)',
);

db.transaction(() => {
  for (let i = 1; i <= 1000; i++) {
    patient.run('Patient ' + i, '000' + i);
  }

  for (let i = 1; i <= 50; i++) {
    doctor.run('Doctor ' + i, 'Test');
  }

  for (let i = 0; i < 5000; i++) {
    appointment.run((i % 1000) + 1, (i % 50) + 1, '2026-01-01');
  }
})();

function measure(name, sql, params = []) {
  const statement = db.prepare(sql);
  const plan = db.prepare('EXPLAIN QUERY PLAN ' + sql).all(...params);
  const rows = statement.all(...params).length;

  const started = performance.now();

  for (let i = 0; i < 100; i++) {
    statement.all(...params);
  }

  return {
    name,
    rows,
    averageMs: Number(((performance.now() - started) / 100).toFixed(4)),
    plan,
  };
}

const appointments = `
  SELECT id, patient_id AS patientId, doctor_id AS doctorId, date
  FROM appointments ORDER BY id DESC
`;

const patients = 'SELECT id, name, phone FROM patients ORDER BY id DESC';

const report = {
  queries: [
    measure('appointments-before', appointments),
    measure('appointments-after', appointments + ' LIMIT ? OFFSET ?', [100, 0]),
    measure('patients-before', patients),
    measure('patients-after', patients + ' LIMIT ? OFFSET ?', [100, 0]),
  ],
  indexes: {
    patients: db.pragma('index_list(patients)'),
    doctors: db.pragma('index_list(doctors)'),
    appointments: db.pragma('index_list(appointments)'),
    idempotency: db.pragma('index_list(idempotency_records)'),
  },
};

mkdirSync('reports/performance', { recursive: true });

writeFileSync('reports/performance/sqlite-plan.json', JSON.stringify(report, null, 2));

console.log(JSON.stringify(report, null, 2));

db.close();
