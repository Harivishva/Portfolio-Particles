const menuBtn = document.querySelector(".menu-btn");
const navLinks = document.querySelector(".nav-links");
function setMenu(open) {
    navLinks.classList.toggle("active", open);
    menuBtn.setAttribute("aria-expanded", open);
}
menuBtn.addEventListener("click", () => setMenu(!navLinks.classList.contains("active")));
navLinks.addEventListener("click", (event) => {
    if (event.target.closest("a")) setMenu(false);
});

// A section taller than the window scrolls to its end before it holds still, so nothing is ever cut off
const holds = document.querySelectorAll(".hold");
const setHold = (hold) => hold.style.setProperty("--stick", Math.min(0, innerHeight - hold.offsetHeight) + "px");
const holdSizes = new ResizeObserver((entries) => entries.forEach((entry) => setHold(entry.target)));
holds.forEach((hold) => holdSizes.observe(hold));
addEventListener("resize", () => holds.forEach(setHold));

// Project pictures open in a window on top of the page
const shot = document.getElementById("shot");
document.addEventListener("click", (event) => {
    const link = event.target.closest("[data-shot]");
    if (!link || event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    const image = shot.querySelector("img");
    image.src = link.href;
    image.alt = link.dataset.shot;
    shot.querySelector("span").textContent = link.closest(".stop").querySelector("h3").textContent;
    shot.showModal();
});
shot.addEventListener("click", (event) => { if (event.target === shot || event.target.closest("button")) shot.close(); });

// The form is handled by Netlify Forms (see the data-netlify attribute in index.html)
const form = document.getElementById("contactForm");
const sendBtn = form.querySelector("button[type=submit]");
form.addEventListener("submit", async (event) => {
    event.preventDefault();
    sendBtn.disabled = true;
    try {
        const response = await fetch("/", {
            method: "POST",
            headers: { "Content-Type": "application/x-www-form-urlencoded" },
            body: new URLSearchParams(new FormData(form)).toString()
        });
        if (!response.ok) {
            throw new Error("Form submission failed: " + response.status);
        }
        showAlert("successAlert");
        form.reset();
    } catch (error) {
        showAlert("failureAlert");
        console.error(error);
    } finally {
        sendBtn.disabled = false;
    }
});

let alertTimer;
function showAlert(id) {
    const alertBox = document.getElementById(id);
    alertBox.classList.add("show");
    clearTimeout(alertTimer);
    alertTimer = setTimeout(() => alertBox.classList.remove("show"), 6000);
}

function closeAlert(button) {
    button.parentElement.classList.remove("show");
}
