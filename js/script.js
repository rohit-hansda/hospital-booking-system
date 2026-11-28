(() => {
    "use strict";

    // Some pages load this script twice.
    if (window.HospitalCare) return;

    const pages = new URL("../pages/", document.currentScript.src);
    const protectedPages = ["appointment.html", "dashboard.html", "profile.html"];
    const sessionKey = "hospitalCare.session";
    const accountKey = email => "hospitalCare.account:" + email;
    const appointmentsKey = email => "hospitalCare.appointments:" + email;
    const normalizeEmail = email => email.trim().toLowerCase();

    function read(key) {
        const value = localStorage.getItem(key);
        try {
            return JSON.parse(value);
        } catch {
            return null;
        }
    }

    function findAccount(email) {
        const account = read(accountKey(email));
        if (account) return account;

        const legacyAccount = read("user");
        if (typeof legacyAccount?.email === "string" && normalizeEmail(legacyAccount.email) === email) {
            return legacyAccount;
        }
        return null;
    }

    function currentAccount() {
        try {
            const email = sessionStorage.getItem(sessionKey);
            return email ? findAccount(email) : null;
        } catch {
            return null;
        }
    }

    async function passwordHash(password, salt) {
        const key = await crypto.subtle.importKey(
            "raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]
        );
        const bits = await crypto.subtle.deriveBits({
            name: "PBKDF2",
            salt: Uint8Array.from(atob(salt), character => character.charCodeAt(0)),
            iterations: 600000,
            hash: "SHA-256"
        }, key, 256);
        return btoa(String.fromCharCode(...new Uint8Array(bits)));
    }

    async function accountWithPassword({ fullName, email, phone, password }) {
        const salt = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16))));
        const hash = await passwordHash(password, salt);
        return { fullName, email, phone, salt, hash };
    }

    function updateAccount(email, update) {
        return navigator.locks ? navigator.locks.request(accountKey(email), update) : update();
    }

    async function register(account) {
        if (findAccount(account.email)) return false;
        const saved = await accountWithPassword(account);
        return updateAccount(account.email, () => {
            if (findAccount(account.email)) return false;
            localStorage.setItem(accountKey(account.email), JSON.stringify(saved));
            return true;
        });
    }

    async function signIn(email, password) {
        const account = findAccount(email);
        if (!account) return false;

        if (account.hash) {
            if (await passwordHash(password, account.salt) !== account.hash) return false;
        } else {
            if (password !== account.password) return false;
            const saved = await accountWithPassword({ ...account, email, password });
            await updateAccount(email, () => {
                localStorage.setItem(accountKey(email), JSON.stringify(saved));
                localStorage.removeItem("user");
            });
        }

        sessionStorage.setItem(sessionKey, email);
        return true;
    }

    function returnURL() {
        const next = new URLSearchParams(location.search).get("next");
        const fallback = new URL("dashboard.html", pages);
        if (!next) return fallback;

        try {
            const candidate = new URL(next, pages);
            if (candidate.origin === pages.origin && protectedPages.some(page =>
                candidate.pathname === new URL(page, pages).pathname
            )) {
                return candidate;
            }
        } catch {
            // Invalid return addresses go to the dashboard.
        }
        return fallback;
    }

    function authURL(page, next) {
        const url = new URL(page, pages);
        if (!next && new URLSearchParams(location.search).has("next")) next = returnURL();
        if (next) url.searchParams.set("next", next.pathname + next.search + next.hash);
        return url;
    }

    function showMessage(form, message) {
        let status = form.querySelector('[role="status"]');
        if (!status) {
            status = document.createElement("p");
            status.setAttribute("role", "status");
            form.append(status);
        }
        status.textContent = message;
        return status;
    }

    function appointmentsFor(email) {
        const saved = read(appointmentsKey(email));
        const appointments = Array.isArray(saved) ? saved : [];
        const legacy = read("appointment");
        if (typeof legacy?.patientEmail === "string" && normalizeEmail(legacy.patientEmail) === email) {
            return [...appointments, legacy];
        }
        return appointments;
    }

    function bookAppointment(email, appointment) {
        return updateAccount(email, () => {
            if (appointmentsFor(email).some(saved =>
                saved.doctor === appointment.doctor &&
                saved.appointmentDate === appointment.appointmentDate &&
                saved.appointmentTime === appointment.appointmentTime
            )) {
                return false;
            }

            const key = appointmentsKey(email);
            const saved = read(key);
            const appointments = Array.isArray(saved) ? saved : [];
            localStorage.setItem(key, JSON.stringify([...appointments, appointment]));
            return true;
        });
    }

    function updateDetail(row, value) {
        const label = row.querySelector("strong");
        row.replaceChildren(label, document.createTextNode(" " + value));
    }

    function showDashboard(dashboard, account) {
        dashboard.querySelector("h1 + p").textContent = "Welcome, " + account.fullName;
        const card = dashboard.querySelector(".dashboard-card");
        const rows = [...card.querySelectorAll("p")];
        const appointments = appointmentsFor(normalizeEmail(account.email))
            .map(appointment => ({
                ...appointment,
                startsAt: new Date(appointment.appointmentDate + "T" + appointment.appointmentTime)
            }))
            .filter(appointment => Number.isFinite(appointment.startsAt.getTime()))
            .sort((first, second) => first.startsAt - second.startsAt);

        const dateFormat = new Intl.DateTimeFormat("en-GB", { dateStyle: "long" });
        const timeFormat = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit" });
        const upcoming = appointments.find(appointment => appointment.startsAt > new Date());
        if (upcoming) {
            const values = [upcoming.doctor, upcoming.department,
                dateFormat.format(upcoming.startsAt), timeFormat.format(upcoming.startsAt)];
            rows.forEach((row, index) => updateDetail(row, values[index]));
        } else {
            rows[0].textContent = "No upcoming appointments. Use Book Appointment to schedule a visit.";
            rows.slice(1).forEach(row => row.remove());
        }

        const history = document.createElement("div");
        history.className = card.className;
        history.id = "appointment-history";
        const heading = document.createElement("h2");
        heading.textContent = "Appointment History";
        history.append(heading);
        const entries = appointments.slice().reverse().map(appointment =>
            [appointment.doctor, appointment.department, dateFormat.format(appointment.startsAt),
                timeFormat.format(appointment.startsAt)].join(" · ")
        );
        for (const entry of entries.length ? entries : ["No appointments booked yet."]) {
            const row = document.createElement("p");
            row.textContent = entry;
            history.append(row);
        }
        card.after(history);
        if (location.hash === "#appointment-history") history.scrollIntoView();

        dashboard.querySelector('a[href="login.html"]').addEventListener("click", () => {
            sessionStorage.removeItem(sessionKey);
        });
    }

    function showProfile(profile, account) {
        const rows = profile.querySelectorAll(".profile-details p");
        const values = [account.fullName, account.email, account.phone,
            account.age, account.gender, account.bloodGroup];
        rows.forEach((row, index) => updateDetail(row, values[index] || "Not provided"));

        const image = profile.querySelector(".profile-image img");
        const hideMissingImage = () => { image.parentElement.hidden = true; };
        image.addEventListener("error", hideMissingImage, { once: true });
        if (image.complete && !image.naturalWidth) hideMissingImage();
    }

    function setUpContactForm(form) {
        const [name, email, subject, message] = form.querySelectorAll("input, textarea");
        form.querySelector('button[type="submit"]').textContent = "Prepare Email";
        form.addEventListener("submit", event => {
            event.preventDefault();
            const body = [message.value.trim(), "", name.value.trim(), email.value.trim()].join("\r\n");
            const draft = document.createElement("a");
            draft.href = "mailto:hospitalcare@gmail.com?subject=" + encodeURIComponent(subject.value.trim()) +
                "&body=" + encodeURIComponent(body);
            draft.textContent = "Open email draft";
            const status = showMessage(form, "Review and send your message in your email app. ");
            status.append(draft);
        });
    }

    document.addEventListener("DOMContentLoaded", () => {
        const isProtectedPage = protectedPages.some(page => new URL(page, pages).pathname === location.pathname);
        const account = currentAccount();
        if (isProtectedPage && !account) {
            location.replace(authURL("login.html", new URL(location.href)));
            return;
        }
        if (isProtectedPage) {
            window.addEventListener("pageshow", event => {
                if (event.persisted) location.reload();
            });
        }

        const loginLink = document.querySelector('.nav-links a[href$="login.html"]');
        if (account && loginLink) {
            loginLink.href = new URL("dashboard.html", pages);
            loginLink.textContent = "Dashboard";
        }

        document.querySelector(".hero-text button")?.addEventListener("click", () => {
            location.href = new URL("appointment.html", pages);
        });
        const serviceDestinations = ["appointment.html", "doctors.html", "dashboard.html#appointment-history"];
        document.querySelectorAll(".service-card h3").forEach((heading, index) => {
            const link = document.createElement("a");
            link.href = new URL(serviceDestinations[index], pages);
            link.textContent = heading.textContent;
            heading.replaceChildren(link);
        });

        document.querySelectorAll(".doctor-card").forEach(card => {
            const link = card.querySelector('a[href="appointment.html"]');
            const url = new URL(link.href);
            url.searchParams.set("doctor", card.querySelector("h2").textContent.trim());
            link.href = url;
        });

        const contactForm = document.querySelector(".contact-section form");
        if (contactForm) setUpContactForm(contactForm);

        const dashboard = document.querySelector(".dashboard-container");
        if (dashboard) showDashboard(dashboard, account);

        const profile = document.querySelector(".profile-container");
        if (profile) showProfile(profile, account);
    }, { once: true });

    window.HospitalCare = {
        authURL, bookAppointment, currentAccount, normalizeEmail, register, returnURL, showMessage, signIn
    };
})();
