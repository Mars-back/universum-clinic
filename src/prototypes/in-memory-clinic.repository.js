import { invalid } from '../errors.js';

export function createMemoryRepository() {
  const patients = [{ id: 1, name: 'Іван Петренко', phone: '0501234567' }];

  const doctors = [{ id: 1, name: 'Олена Коваль', specialization: 'Терапевт' }];

  const appointments = [{ id: 1, patientId: 1, doctorId: 1, date: '2026-12-17' }];

  function insert(items, data) {
    const item = { id: items.length + 1, ...data };
    items.unshift(item);
    return item;
  }

  return {
    findPatients() {
      return patients.slice();
    },

    insertPatient(name, phone) {
      return insert(patients, { name, phone });
    },

    findDoctors() {
      return doctors.slice();
    },

    insertDoctor(name, specialization) {
      return insert(doctors, { name, specialization });
    },

    findAppointments() {
      return appointments.slice();
    },

    insertAppointment(patientId, doctorId, date) {
      const patientExists = patients.some((item) => item.id === patientId);
      const doctorExists = doctors.some((item) => item.id === doctorId);

      if (!patientExists || !doctorExists) {
        throw invalid('Пацієнта або лікаря з таким id немає.');
      }

      return insert(appointments, { patientId, doctorId, date });
    },
  };
}
