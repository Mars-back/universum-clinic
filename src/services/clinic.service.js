import { invalid } from '../errors.js';
import { log } from '../logging/logger.js';

function text(value, field) {
  if (typeof value !== 'string' || !value.trim()) {
    throw invalid(`Поле «${field}» має бути непорожнім текстом.`);
  }

  return value.trim();
}

export function createClinicService(repository, reader) {
  return {
    listPatients(query) {
      log('service', 'listPatients');
      return reader.listPatients(query);
    },

    addPatient(data, key) {
      log('service', 'addPatient');

      return repository.insertPatient(text(data?.name, 'ПІБ'), text(data?.phone, 'Телефон'), key);
    },

    listDoctors(query) {
      log('service', 'listDoctors');
      return reader.listDoctors(query);
    },

    addDoctor(data, key) {
      log('service', 'addDoctor');

      return repository.insertDoctor(
        text(data?.name, 'ПІБ'),
        text(data?.specialization, 'Спеціалізація'),
        key,
      );
    },

    listAppointments(query) {
      log('service', 'listAppointments');
      return reader.listAppointments(query);
    },

    addAppointment(data, key) {
      log('service', 'addAppointment');

      const patientId = data?.patientId;
      const doctorId = data?.doctorId;
      const date = text(data?.date, 'Дата');

      if (
        !Number.isSafeInteger(patientId) ||
        patientId < 1 ||
        !Number.isSafeInteger(doctorId) ||
        doctorId < 1
      ) {
        throw invalid('patientId і doctorId мають бути додатними цілими числами.');
      }

      const parsed = new Date(date);

      if (
        !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
        Number.isNaN(parsed.getTime()) ||
        parsed.toISOString().slice(0, 10) !== date
      ) {
        throw invalid('Дата має існувати та мати формат YYYY-MM-DD.');
      }

      return repository.insertAppointment(patientId, doctorId, date, key);
    },
  };
}
