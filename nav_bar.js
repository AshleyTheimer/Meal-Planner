document.getElementById("navbar").innerHTML = `
  <nav>
    <div class="nav">
      <a href="index.html"><h1>Washington County Jail Menus</h1></a>
      <div class="buttonsOption">
        <a href="index.html" class="buttons">Home</a>
        <a href="calendar.html" class="buttons">Menu</a>
        <a href="recipes.html" class="buttons">Recipes</a>
        <a href="inventory.html" class="buttons">Inventory</a>
      </div>
    </div>
  </nav>
`;

// Highlight the current page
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