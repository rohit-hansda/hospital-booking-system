document.addEventListener("DOMContentLoaded", () => {
    const { bookAppointment, currentAccount, normalizeEmail, showMessage } = window.HospitalCare;
    const account = currentAccount();
    if (!account) return;

    const form = document.getElementById("appointmentForm");
    const submit = form.querySelector('button[type="submit"]');
    const [patientName, patientEmail] = form.querySelectorAll('[id="patientName"]');
    const patientPhone = form.querySelector("#patientPhone");
    const department = form.querySelector("#department");
    const doctor = form.querySelector("#doctor");
    const appointmentDate = form.querySelector("#appointmentDate");
    const appointmentTime = form.querySelector("#appointmentTime");
    const reason = form.querySelector("#reason");

    // The original markup gives the name and email inputs the same ID.
    patientEmail.id = "patientEmail";
    patientEmail.type = "email";
    patientEmail.placeholder = "Enter your email";
    patientEmail.previousElementSibling.htmlFor = patientEmail.id;
    patientName.previousElementSibling.htmlFor = patientName.id;
    patientName.value = account.fullName;
    patientEmail.value = account.email;
    patientPhone.value = account.phone || "";

    const doctorDepartments = new Map([
        ["Dr. Ananya Sen", "Cardiology"],
        ["Dr. Arjun Das", "Neurology"],
        ["Dr. Priya Roy", "Pediatrics"]
    ]);

    function matchDoctors() {
        for (const option of doctor.options) {
            const unavailable = option.value && department.value &&
                doctorDepartments.get(option.value) !== department.value;
            option.hidden = option.disabled = Boolean(unavailable);
        }
        if (doctor.selectedOptions[0]?.disabled) doctor.value = "";
        doctor.options[0].textContent = [...doctor.options].some(option => option.value && !option.disabled)
            ? "Choose Doctor"
            : "No doctors available in this department";
    }

    const selectedDoctor = new URLSearchParams(location.search).get("doctor");
    if (doctorDepartments.has(selectedDoctor)) {
        department.value = doctorDepartments.get(selectedDoctor);
        doctor.value = selectedDoctor;
    }
    matchDoctors();
    department.addEventListener("change", matchDoctors);
    doctor.addEventListener("change", () => {
        if (doctor.value) department.value = doctorDepartments.get(doctor.value);
        matchDoctors();
    });

    const today = new Date();
    today.setMinutes(today.getMinutes() - today.getTimezoneOffset());
    appointmentDate.min = today.toISOString().slice(0, 10);

    form.addEventListener("submit", async event => {
        event.preventDefault();
        if (submit.disabled) return;

        const appointment = {
            patientName: patientName.value.trim(),
            patientEmail: normalizeEmail(patientEmail.value),
            patientPhone: patientPhone.value.trim(),
            department: department.value,
            doctor: doctor.value,
            appointmentDate: appointmentDate.value,
            appointmentTime: appointmentTime.value,
            reason: reason.value.trim()
        };

        if (!appointment.patientName || !appointment.patientPhone || !appointment.reason) {
            showMessage(form, "Enter the patient name, phone number, and reason for the visit.");
            return;
        }
        if (doctorDepartments.get(appointment.doctor) !== appointment.department) {
            showMessage(form, "Choose a doctor from the selected department.");
            return;
        }
        const startsAt = new Date(appointment.appointmentDate + "T" + appointment.appointmentTime);
        if (!(startsAt > new Date())) {
            showMessage(form, "Choose a future appointment date and time.");
            return;
        }

        submit.disabled = true;
        showMessage(form, "");
        try {
            if (!await bookAppointment(normalizeEmail(account.email), appointment)) {
                showMessage(form, "You already booked this doctor at that date and time.");
                return;
            }
            location.assign("dashboard.html");
        } catch {
            showMessage(form, "The appointment could not be saved. Check browser storage and try again.");
        } finally {
            submit.disabled = false;
        }
    });
}, { once: true });
