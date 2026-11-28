document.addEventListener("DOMContentLoaded", () => {
    const form = document.getElementById("loginForm");
    const submit = form.querySelector('button[type="submit"]');
    const registerLink = document.querySelector(".register-link a");
    const { authURL, normalizeEmail, returnURL, showMessage, signIn } = window.HospitalCare;
    const params = new URLSearchParams(location.search);

    registerLink.href = authURL("register.html");
    if (params.get("registered") === "1") {
        showMessage(form, "Account created. Sign in to continue.");
    }

    form.addEventListener("submit", async event => {
        event.preventDefault();
        if (submit.disabled) return;

        const email = normalizeEmail(form.elements.email.value);
        const password = form.elements.password.value;
        submit.disabled = true;
        showMessage(form, "");
        try {
            if (await signIn(email, password)) {
                location.replace(returnURL());
            } else {
                showMessage(form, "The email or password is incorrect.");
            }
        } catch {
            showMessage(form, "Sign-in is unavailable. Check browser storage and try again.");
        } finally {
            submit.disabled = false;
        }
    });
}, { once: true });
