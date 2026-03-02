document.addEventListener('DOMContentLoaded', function () {

  let selectedEvent = null;

  // ===============================
  // MODAL ELEMENTS
  // ===============================
  const changeMenuWindow = document.getElementById("foodchangeMenuWindow");
  const mealItemList = document.getElementById("mealItemList");
  const editorTitle = document.getElementById("editorTitle");
  const saveBtn = document.getElementById("saveFood");
  const closeBtn = changeMenuWindow.querySelector(".close");
  const foodSelect = document.getElementById("foodSelect");
  const addItem = document.getElementById("addItem");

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
  // MEAL → BASE HOUR
  // ===============================
  function getMealBaseHour(meal) {
    return {
      breakfast: 0,
      lunch: 1,
      dinner: 2
    }[meal];
  }

  // ===============================
  // CALENDAR SETUP
  // ===============================
  const calendarEl = document.getElementById('calendar');

  const calendar = new FullCalendar.Calendar(calendarEl, {

    initialView: 'timeGridWeek',
    allDaySlot: false,
    height: "90vh",
    expandRows: true,
	displayEventTime: false,
    slotMinTime: "00:00:00",
    slotMaxTime: "03:00:00",
    slotDuration: "01:00:00",

    headerToolbar: {
      left: 'prev,next today',
      center: 'title',
      right: 'timeGridWeek,dayGridMonth'
    },

    // Rename time labels to meals
    slotLabelContent: function(arg) {
      const hour = arg.date.getHours();
      if (hour === 0) return { html: "Breakfast" };
      if (hour === 1) return { html: "Lunch" };
      if (hour === 2) return { html: "Dinner" };
      return {};
    },

    // ===============================
    // SAMPLE EVENTS (VERTICAL STACKED)
    // ===============================
    events: [

      // Breakfast
      {
        id: "1",
        title: "Pancakes",
        start: "2026-02-12T00:00:00",
        end:   "2026-02-12T00:10:00",
        extendedProps: { meal: "breakfast" }
      },
      {
        id: "2",
        title: "Cereal",
        start: "2026-02-12T00:10:00",
        end:   "2026-02-12T00:20:00",
        extendedProps: { meal: "breakfast" }
      },
      {
        id: "3",
        title: "Bacon",
        start: "2026-02-12T00:20:00",
        end:   "2026-02-12T00:30:00",
        extendedProps: { meal: "breakfast" }
      },

      // Lunch
      {
        id: "4",
        title: "Turkey Sandwich",
        start: "2026-02-12T01:00:00",
        end:   "2026-02-12T01:10:00",
        extendedProps: { meal: "lunch" }
      },

      // Dinner
      {
        id: "5",
        title: "Spaghetti",
        start: "2026-02-12T02:00:00",
        end:   "2026-02-12T02:10:00",
        extendedProps: { meal: "dinner" }
      },
      {
        id: "6",
        title: "Meatballs",
        start: "2026-02-12T02:10:00",
        end:   "2026-02-12T02:20:00",
        extendedProps: { meal: "dinner" }
      }
    ],

    // ===============================
    // EVENT CLICK
    // ===============================
    eventClick: function(info) {

      selectedEvent = info.event;

      const date = selectedEvent.start;
      const dayName = date.toLocaleDateString('en-US', { weekday: 'long' });
      const mealType = selectedEvent.extendedProps.meal;

      editorTitle.textContent = `${dayName} - ${mealType}`;

      buildLeftPanel(date.toISOString().split("T")[0], mealType);

      changeMenuWindow.style.display = "block";
      populateFoodDropdown();
    }

  });

  calendar.render();

  // ===============================
  // BUILD LEFT PANEL
  // ===============================
  function buildLeftPanel(dateStr, mealType) {

    const allEvents = calendar.getEvents();

    const matchingEvents = allEvents.filter(event =>
      event.startStr.startsWith(dateStr) &&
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

      if (selectedEvent && event.id === selectedEvent.id) {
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
        rebuildMealTimes(dateStr, mealType);
        buildLeftPanel(dateStr, mealType);
      });

      label.appendChild(input);
      label.appendChild(span);
      label.appendChild(removeBtn);

      mealItemList.appendChild(label);
    });
  }

  // ===============================
  // REBUILD TIMES AFTER DELETE
  // ===============================
  function rebuildMealTimes(dateStr, mealType) {

    const baseHour = getMealBaseHour(mealType);

    const events = calendar.getEvents().filter(e =>
      e.startStr.startsWith(dateStr) &&
      e.extendedProps.meal === mealType
    );

    events.sort((a, b) => a.start - b.start);

    events.forEach((event, index) => {

      const start = new Date(`${dateStr}T00:00:00`);
      start.setHours(baseHour);
      start.setMinutes(index * 10);

      const end = new Date(start);
      end.setMinutes(start.getMinutes() + 10);

      event.setStart(start);
      event.setEnd(end);
    });
  }

  // ===============================
  // ADD ITEM
  // ===============================
  addItem.addEventListener("click", function () {

    if (!selectedEvent) return;

    const dateStr = selectedEvent.startStr.split("T")[0];
    const mealType = selectedEvent.extendedProps.meal;
    const baseHour = getMealBaseHour(mealType);

    const existing = calendar.getEvents().filter(e =>
      e.startStr.startsWith(dateStr) &&
      e.extendedProps.meal === mealType
    );

    const index = existing.length;

    const start = new Date(`${dateStr}T00:00:00`);
    start.setHours(baseHour);
    start.setMinutes(index * 10);

    const end = new Date(start);
    end.setMinutes(start.getMinutes() + 10);

    calendar.addEvent({
      title: "New Item",
      start: start,
      end: end,
      extendedProps: { meal: mealType }
    });

    buildLeftPanel(dateStr, mealType);
  });

});

// ===============================
// LOAD DROPDOWN FROM DATABASE
// ===============================
async function populateFoodDropdown() {

  const select = document.getElementById("foodSelect");

  if (!window.allRecipes || window.allRecipes.length === 0) {
    await loadRecipes();
  }

  select.innerHTML = '<option value="">Select a Search Result...</option>';

  window.allRecipes.forEach(recipe => {
    const option = document.createElement("option");
    option.value = recipe.Name;
    option.textContent = recipe.Name;
    select.appendChild(option);
  });

  const addOption = document.createElement("option");
  addOption.value = "add_new";
  addOption.textContent = "Add New Item...";
  select.appendChild(addOption);
}

// ===============================
// PRINT BUTTON
// ===============================
document.getElementById("printCalendar").addEventListener("click", function(){
   window.print();
});