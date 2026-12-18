import { invalid } from '../errors.js';
import { conflict, fingerprint } from '../idempotency.js';

export function createMemoryRepository() {
  const patients = [{ id: 1, name: 'Іван Петренко', phone: '0501234567' }];

  const doctors = [{ id: 1, name: 'Олена Коваль', specialization: 'Терапевт' }];

  const appointments = [{ id: 1, patientId: 1, doctorId: 1, date: '2026-12-17' }];

  const requests = new Map();

  function insert(items, data) {
    const item = { id: items.length + 1, ...data };
    items.unshift(item);
    return item;
  }

  function create(operation, data, key, work) {
    const requestKey = JSON.stringify([operation, key]);
    const hash = key ? fingerprint(data) : undefined;

    if (key && requests.has(requestKey)) {
      const previous = requests.get(requestKey);

      if (previous.hash !== hash) {
        throw conflict();
      }

      return { record: previous.record, replayed: true };
    }

    const record = work();

    if (key) {
      requests.set(requestKey, { hash, record });
    }

    return { record, replayed: false };
  }

  return {
    findPatients(limit = 100, offset = 0) {
      return patients.slice(offset, offset + limit);
    },

    insertPatient(name, phone, key) {
      return create('patients', { name, phone }, key, () => insert(patients, { name, phone }));
    },

    findDoctors(limit = 100, offset = 0) {
      return doctors.slice(offset, offset + limit);
    },

    insertDoctor(name, specialization, key) {
      return create('doctors', { name, specialization }, key, () =>
        insert(doctors, { name, specialization }),
      );
    },

    findAppointments(limit = 100, offset = 0) {
      return appointments.slice(offset, offset + limit);
    },

    insertAppointment(patientId, doctorId, date, key) {
      return create('appointments', { patientId, doctorId, date }, key, () => {
        const patientExists = patients.some((item) => item.id === patientId);
        const doctorExists = doctors.some((item) => item.id === doctorId);

        if (!patientExists || !doctorExists) {
          throw invalid('Пацієнта або лікаря з таким id немає.');
        }

        return insert(appointments, { patientId, doctorId, date });
      });
    },
  };
}
