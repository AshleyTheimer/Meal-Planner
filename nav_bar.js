fetch("nav_bar.html")
.then(res => res.text())
.then(data => {
    document.getElementById("navbar").innerHTML = data;

    let currentPage = window.location.pathname.split("/").pop();

    if (currentPage === "" || currentPage === "/") {
        currentPage = "index.html";
    }

    const navLinks = document.querySelectorAll(".buttonsOption a");

    navLinks.forEach(link => {
        const linkPage = link.getAttribute("href").split("/").pop();

        if (linkPage === currentPage) {
            link.classList.add("current");
        }
    });
});