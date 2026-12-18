export interface Patient {
  id: number;
  name: string;
  phone: string;
}

export interface Doctor {
  id: number;
  name: string;
  specialization: string;
}

export interface Appointment {
  id: number;
  patientId: number;
  doctorId: number;
  date: string;
}

export interface PageQuery {
  limit?: unknown;
  offset?: unknown;
}

export interface ReaderAdapter {
  findPatients(limit: number, offset: number): Patient[];
  findDoctors(limit: number, offset: number): Doctor[];
  findAppointments(limit: number, offset: number): Appointment[];
}

export function createClinicReader(adapter: ReaderAdapter, invalid: (message: string) => Error) {
  function pagination(query: PageQuery = {}) {
    const limit = query.limit ?? '100';
    const offset = query.offset ?? '0';

    if (
      typeof limit !== 'string' ||
      !/^\d+$/.test(limit) ||
      Number(limit) < 1 ||
      Number(limit) > 200
    ) {
      throw invalid('limit має бути цілим числом від 1 до 200.');
    }

    if (
      typeof offset !== 'string' ||
      !/^\d+$/.test(offset) ||
      !Number.isSafeInteger(Number(offset))
    ) {
      throw invalid('offset має бути невід’ємним цілим числом.');
    }

    return {
      limit: Number(limit),
      offset: Number(offset),
    };
  }

  return {
    listPatients(query?: PageQuery) {
      const { limit, offset } = pagination(query);
      return adapter.findPatients(limit, offset);
    },

    listDoctors(query?: PageQuery) {
      const { limit, offset } = pagination(query);
      return adapter.findDoctors(limit, offset);
    },

    listAppointments(query?: PageQuery) {
      const { limit, offset } = pagination(query);
      return adapter.findAppointments(limit, offset);
    },
  };
}
