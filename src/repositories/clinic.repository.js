export function createClinicRepository(db) {
  return {
    findPatients() {
      return db.prepare('SELECT id, name, phone FROM patients ORDER BY id DESC').all();
    },

    insertPatient(name, phone) {
      const result = db
        .prepare('INSERT INTO patients (name, phone) VALUES (?, ?)')
        .run(name, phone);

      return { id: Number(result.lastInsertRowid), name, phone };
    },

    findDoctors() {
      return db.prepare('SELECT id, name, specialization FROM doctors ORDER BY id DESC').all();
    },

    insertDoctor(name, specialization) {
      const result = db
        .prepare('INSERT INTO doctors (name, specialization) VALUES (?, ?)')
        .run(name, specialization);

      return { id: Number(result.lastInsertRowid), name, specialization };
    },

    findAppointments() {
      return db
        .prepare(
          `SELECT id, patient_id AS patientId, doctor_id AS doctorId, date
           FROM appointments ORDER BY id DESC`,
        )
        .all();
    },

    insertAppointment(patientId, doctorId, date) {
      const result = db
        .prepare('INSERT INTO appointments (patient_id, doctor_id, date) VALUES (?, ?, ?)')
        .run(patientId, doctorId, date);

      return { id: Number(result.lastInsertRowid), patientId, doctorId, date };
    },
  };
}
