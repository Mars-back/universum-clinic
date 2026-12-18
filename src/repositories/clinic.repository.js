import { httpError, invalid } from '../errors.js';
import { conflict, fingerprint } from '../idempotency.js';
import { log } from '../logging/logger.js';

function isBusy(error) {
  return (
    typeof error.code === 'string' &&
    (error.code.startsWith('SQLITE_BUSY') || error.code.startsWith('SQLITE_LOCKED'))
  );
}

export function runWithRetry(work, retryable = true, operation = 'database') {
  const maxAttempts = retryable ? 3 : 1;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return work();
    } catch (error) {
      if (!isBusy(error)) {
        throw error;
      }

      if (attempt === maxAttempts) {
        throw httpError(503, 'База даних тимчасово недоступна.');
      }

      log('repository', 'retry', {
        operation,
        attempt,
      });

      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, attempt * 20);
    }
  }
}

function execute(operation, work, retryable = true) {
  const started = Date.now();

  log('repository', 'started', { operation });

  try {
    const result = runWithRetry(work, retryable, operation);

    const details = Array.isArray(result)
      ? { rows: result.length }
      : {
          recordId: result.record.id,
          replayed: result.replayed,
        };

    log('repository', 'completed', {
      operation,
      ...details,
      durationMs: Date.now() - started,
    });

    return result;
  } catch (error) {
    log('repository', 'failed', {
      operation,
      code: error.code ?? 'DATABASE_ERROR',
      status: error.status ?? 500,
      durationMs: Date.now() - started,
    });

    throw error;
  }
}

export function createClinicRepository(db) {
  const findRequest = db.prepare(`
    SELECT request_hash, response_json
    FROM idempotency_records
    WHERE operation = ? AND request_key = ?
  `);

  const saveRequest = db.prepare(`
    INSERT INTO idempotency_records
      (operation, request_key, request_hash, response_json)
    VALUES (?, ?, ?, ?)
  `);

  function create(operation, data, key, insert) {
    const transaction = db.transaction(() => {
      const hash = key ? fingerprint(data) : undefined;

      if (key) {
        const previous = findRequest.get(operation, key);

        if (previous) {
          if (previous.request_hash !== hash) {
            throw conflict();
          }

          return {
            record: JSON.parse(previous.response_json),
            replayed: true,
          };
        }
      }

      const record = insert();

      if (key) {
        saveRequest.run(operation, key, hash, JSON.stringify(record));
      }

      return { record, replayed: false };
    });

    return execute(
      `insert:${operation}`,
      () => {
        try {
          return transaction.immediate();
        } catch (error) {
          if (error.code === 'SQLITE_CONSTRAINT_FOREIGNKEY') {
            throw invalid('Пацієнта або лікаря з таким id немає.');
          }

          throw error;
        }
      },
      Boolean(key),
    );
  }

  return {
    findPatients(limit = 100, offset = 0) {
      return execute('findPatients', () =>
        db
          .prepare('SELECT id, name, phone FROM patients ORDER BY id DESC LIMIT ? OFFSET ?')
          .all(limit, offset),
      );
    },

    insertPatient(name, phone, key) {
      return create('patients', { name, phone }, key, () => {
        const result = db
          .prepare('INSERT INTO patients (name, phone) VALUES (?, ?)')
          .run(name, phone);

        return { id: Number(result.lastInsertRowid), name, phone };
      });
    },

    findDoctors(limit = 100, offset = 0) {
      return execute('findDoctors', () =>
        db
          .prepare('SELECT id, name, specialization FROM doctors ORDER BY id DESC LIMIT ? OFFSET ?')
          .all(limit, offset),
      );
    },

    insertDoctor(name, specialization, key) {
      return create('doctors', { name, specialization }, key, () => {
        const result = db
          .prepare('INSERT INTO doctors (name, specialization) VALUES (?, ?)')
          .run(name, specialization);

        return { id: Number(result.lastInsertRowid), name, specialization };
      });
    },

    findAppointments(limit = 100, offset = 0) {
      return execute('findAppointments', () =>
        db
          .prepare(
            `
            SELECT id, patient_id AS patientId, doctor_id AS doctorId, date
            FROM appointments ORDER BY id DESC
            LIMIT ? OFFSET ?
          `,
          )
          .all(limit, offset),
      );
    },

    insertAppointment(patientId, doctorId, date, key) {
      return create('appointments', { patientId, doctorId, date }, key, () => {
        const result = db
          .prepare('INSERT INTO appointments (patient_id, doctor_id, date) VALUES (?, ?, ?)')
          .run(patientId, doctorId, date);

        return { id: Number(result.lastInsertRowid), patientId, doctorId, date };
      });
    },
  };
}
