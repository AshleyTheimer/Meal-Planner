document.addEventListener('DOMContentLoaded', function () {

  let selectedEvent = null;

  // ===============================
  // Modal Elements
  // ===============================
  const changeMenuWindow = document.getElementById("foodchangeMenuWindow");
  const mealItemList = document.getElementById("mealItemList");
  const editorTitle = document.getElementById("editorTitle");
  const saveBtn = document.getElementById("saveFood");
  const closeBtn = changeMenuWindow.querySelector(".close");
  const foodSelect = document.getElementById("foodSelect");
  const addItem = document.getElementById("addItem");

  // ===============================
  // Close Modal
  // ===============================
  function closeModal() {
    changeMenuWindow.style.display = "none";
    mealItemList.innerHTML = "";
    selectedEvent = null;
  }

  closeBtn.addEventListener("click", closeModal);

  window.addEventListener("click", function (event) {
    if (event.target === changeMenuWindow) {
      closeModal();
    }
  });

  // ===============================
  // Calendar Setup
  // ===============================
  const calendarEl = document.getElementById('calendar');

  const calendar = new FullCalendar.Calendar(calendarEl, {
    initialView: 'timeGridWeek',
	allDaySlot: false,
    height: "90vh",
    expandRows: true,
    slotMinTime: "00:00:00",
    slotMaxTime: "03:00:00",
    slotDuration: "01:00:00",
    eventMaxStack: 999,

    slotLabelContent: function(arg) {
      const hour = arg.date.getHours();
      if (hour === 0) return { html: "Breakfast" };
      if (hour === 1) return { html: "Lunch" };
      if (hour === 2) return { html: "Dinner" };
      return {};
    },

    // ===============================
    // EVENT CLICK
    // ===============================
    eventClick: function(info) {

      selectedEvent = info.event;

      const date = selectedEvent.start;
      const dayName = date.toLocaleDateString('en-US', { weekday: 'long' });
      const mealType = selectedEvent.extendedProps.meal;

      editorTitle.textContent = `${dayName} - ${mealType}`;

      buildLeftPanel(selectedEvent);

      changeMenuWindow.style.display = "block";
	  
	  //Grab the database recipes.
	  populateFoodDropdown();
    },

    // ===============================
    // Sample Events
    // ===============================
    events: [
      { id: "1", title: "Pancakes", start: "2026-02-12T00:00:00", end: "2026-02-12T00:10:00", extendedProps: { meal: "breakfast" } },
      { id: "2", title: "Cereal", start: "2026-02-12T00:10:00", end: "2026-02-12T00:20:00", extendedProps: { meal: "breakfast" } },
      { id: "3", title: "Bacon", start: "2026-02-12T00:20:00", end: "2026-02-12T00:30:00", extendedProps: { meal: "breakfast" } },
      { id: "4", title: "Turkey Sandwich", start: "2026-02-12T01:00:00", extendedProps: { meal: "lunch" } },
      { id: "5", title: "Spaghetti", start: "2026-02-12T02:00:00", end: "2026-02-12T02:08:00", extendedProps: { meal: "dinner" } },
      { id: "6", title: "Meatballs", start: "2026-02-12T02:08:00", end: "2026-02-12T02:16:00", extendedProps: { meal: "dinner" } },
	  { id: "7", title: "More Meatballs", start: "2026-02-12T02:16:00", end: "2026-02-12T02:24:00", extendedProps: { meal: "dinner" } },
	  { id: "8", title: "Mriwbiawbdiawbdiabfiwbowabbifbiwafvwihfhih", start: "2026-02-12T02:24:00", end: "2026-02-12T02:32:00", extendedProps: { meal: "dinner" } },
	  { id: "9", title: "Meatballs", start: "2026-02-12T02:32:00", end: "2026-02-12T02:40:00", extendedProps: { meal: "dinner" } }
    ],

    eventContent: function(arg) {
      const meal = arg.event.extendedProps.meal;
      return {
        html: `<div class="meal-item ${meal}">
                ${arg.event.title}
              </div>`
      };
    },

    headerToolbar: {
      left: 'prev,next today',
      center: 'title',
      right: 'dayGridMonth,timeGridWeek'
    }

  });

  calendar.render();

  // ===============================
  // BUILD LEFT PANEL
  // ===============================
  function buildLeftPanel(clickedEvent) {

    const mealType = clickedEvent.extendedProps.meal;

    const allEvents = calendar.getEvents();
    const matchingEvents = allEvents.filter(event =>
      event.startStr === clickedEvent.startStr &&
      event.extendedProps.meal === mealType
    );

    mealItemList.innerHTML = "";

    matchingEvents.forEach(event => {

      const label = document.createElement("label");
      label.classList.add("food-option");

      const input = document.createElement("input");
      input.type = "radio";
      input.name = "mealItem";
      input.value = event.title;

      if (event.id === clickedEvent.id) {
        input.checked = true;
      }

      const span = document.createElement("span");
      span.textContent = event.title;

      const removeBtn = document.createElement("button");
      removeBtn.textContent = "×";
      removeBtn.type = "button";
      removeBtn.classList.add("remove-item");

      removeBtn.addEventListener("click", function(e) {
        e.stopPropagation();
        event.remove();
        buildLeftPanel(clickedEvent);
      });

      label.appendChild(input);
      label.appendChild(span);
      label.appendChild(removeBtn);

      mealItemList.appendChild(label);
    });
  }

  // ===============================
  // SAVE BUTTON
  // ===============================
  saveBtn.addEventListener("click", function () {

    const selectedRadio = document.querySelector('input[name="mealItem"]:checked');

    if (selectedRadio && selectedEvent) {
      selectedEvent.setProp("title", selectedRadio.value);
    }

    closeModal();
  });

  // ===============================
  // DROPDOWN UPDATE
  // ===============================
  foodSelect.addEventListener("change", function () {

    const selectedRadio = document.querySelector('input[name="mealItem"]:checked');

    if (!selectedRadio) {
      alert("Please select a food item on the left first.");
      return;
    }

    const newValue = this.value;

    selectedRadio.value = newValue;
    selectedRadio.nextElementSibling.textContent = newValue;
  });
  
  // ===============================
// LOAD DROPDOWN FROM DATABASE
// ===============================
async function populateFoodDropdown() {

  const select = document.getElementById("foodSelect");

  // Make sure recipes are loaded
  if (!window.allRecipes || window.allRecipes.length === 0) {
    await loadRecipes();
  }

  // Clear dropdown
  select.innerHTML = '<option value="">Select a Search Result...</option>';

  // Add recipes from database
  window.allRecipes.forEach(recipe => {
    const option = document.createElement("option");
    option.value = recipe.Name;  // or recipe.RecipeID if you prefer
    option.textContent = recipe.Name;
    select.appendChild(option);
  });

  // Add special option at bottom
  const addOption = document.createElement("option");
  addOption.value = "add_new";
  addOption.textContent = "Add New Item...";
  select.appendChild(addOption);
}

  // ===============================
  // ADD ITEM BUTTON
  // ===============================
  addItem.addEventListener("click", function () {

    calendar.addEvent({
      title: "New Item",
      start: selectedEvent.start,
      extendedProps: {
        meal: selectedEvent.extendedProps.meal
      }
    });

    buildLeftPanel(selectedEvent);
  });

});

async function populateFoodDropdown() {
    await loadRecipes();

    const select = document.getElementById("foodSelect");

    // Clear old options except first placeholder
    select.innerHTML = '<option value="">Select a Search Result...</option>';

    window.allRecipes.forEach(recipe => {
        const option = document.createElement("option");
        option.value = recipe.RecipeID;
        option.textContent = recipe.Name;
        select.appendChild(option);
    });

    // Add "Add New Item..." at bottom
    const addOption = document.createElement("option");
    addOption.value = "add_new";
    addOption.textContent = "Add New Item...";
    select.appendChild(addOption);
}



//print button
document.getElementById("printCalendar").addEventListener("click", function(){
   window.print();
});
