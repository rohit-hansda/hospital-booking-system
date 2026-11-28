document.addEventListener("DOMContentLoaded", () => {
    const form = document.getElementById("registerForm");
    const submit = form.querySelector('button[type="submit"]');
    const loginLink = document.querySelector(".login-link a");
    const { authURL, normalizeEmail, register, showMessage } = window.HospitalCare;
    loginLink.href = authURL("login.html");

    form.addEventListener("submit", async event => {
        event.preventDefault();
        if (submit.disabled) return;

        const fields = new FormData(form);
        const fullName = fields.get("fullname").trim();
        const email = normalizeEmail(fields.get("email"));
        const phone = fields.get("phone").trim();
        const password = fields.get("password");

        if (!fullName || !phone) {
            showMessage(form, "Enter your full name and phone number.");
            return;
        }
        if (password !== fields.get("confirmPassword")) {
            showMessage(form, "The passwords do not match.");
            return;
        }

        submit.disabled = true;
        showMessage(form, "");
        try {
            if (!await register({ fullName, email, phone, password })) {
                showMessage(form, "An account already exists for this email address.");
                return;
            }

            const url = authURL("login.html");
            url.searchParams.set("registered", "1");
            location.assign(url);
        } catch {
            showMessage(form, "The account could not be saved. Check browser storage and try again.");
        } finally {
            submit.disabled = false;
        }
    });
}, { once: true });
