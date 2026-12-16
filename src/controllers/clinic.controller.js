export function createClinicController(service) {
  return {
    getPatients(_request, response) {
      response.json(service.listPatients());
    },

    createPatient(request, response) {
      response.status(201).json(service.addPatient(request.body));
    },

    getDoctors(_request, response) {
      response.json(service.listDoctors());
    },

    createDoctor(request, response) {
      response.status(201).json(service.addDoctor(request.body));
    },

    getAppointments(_request, response) {
      response.json(service.listAppointments());
    },

    createAppointment(request, response) {
      response.status(201).json(service.addAppointment(request.body));
    },
  };
}
