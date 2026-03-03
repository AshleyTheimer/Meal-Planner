// ===============================
// GLOBAL VARIABLES
// ===============================
let calendar;             // FullCalendar instance
let selectedEvent = null; // Currently selected event

// ===============================
// MEAL → BASE HOUR
// ===============================
function getMealBaseHour(meal) {
  return { breakfast: 0, lunch: 1, dinner: 2 }[meal] ?? 0;
}

// ===============================
// DOM CONTENT LOADED
// ===============================
document.addEventListener('DOMContentLoaded', async function () {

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
  window.addEventListener("click", e => { if (e.target === changeMenuWindow) closeModal(); });

  // ===============================
  // CALENDAR SETUP
  // ===============================
  const calendarEl = document.getElementById('calendar');

  calendar = new FullCalendar.Calendar(calendarEl, {
    initialView: 'timeGridWeek',
    allDaySlot: false,
    height: "90vh",
    expandRows: true,
    displayEventTime: false,
	firstDay: 1,
    slotMinTime: "00:00:00",
    slotMaxTime: "03:00:00",
    slotDuration: "01:00:00",
    headerToolbar: {
      left: 'prev,next today',
      center: 'title',
      right: 'timeGridWeek,dayGridMonth'
    },

    slotLabelContent: arg => {
      const hour = arg.date.getHours();
      if (hour === 0) return { html: "Breakfast" };
      if (hour === 1) return { html: "Lunch" };
      if (hour === 2) return { html: "Dinner" };
      return {};
    },

    eventClick: info => {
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
  // POPULATE CALENDAR FROM DATABASE
  // ===============================
  await populateCalendar();

  // ===============================
  // ADD ITEM BUTTON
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

  // ===============================
  // PRINT BUTTON
  // ===============================
  document.getElementById("printCalendar").addEventListener("click", () => window.print());

});

// ===============================
// BUILD LEFT PANEL
// ===============================
function buildLeftPanel(dateStr, mealType) {
  const allEvents = calendar.getEvents();
  const matchingEvents = allEvents.filter(event =>
    event.startStr.startsWith(dateStr) &&
    event.extendedProps.meal === mealType
  );

  const mealItemList = document.getElementById("mealItemList");
  mealItemList.innerHTML = "";

  matchingEvents.forEach(event => {
    const label = document.createElement("label");
    label.classList.add("food-option");

    const input = document.createElement("input");
    input.type = "radio";
    input.name = "mealItem";
    input.value = event.title;
    if (selectedEvent && event.id === selectedEvent.id) input.checked = true;

    const span = document.createElement("span");
    span.textContent = event.title;

    const removeBtn = document.createElement("button");
    removeBtn.textContent = "×";
    removeBtn.type = "button";
    removeBtn.classList.add("remove-item");

    removeBtn.addEventListener("click", e => {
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
// LOAD FOOD DROPDOWN
// ===============================
async function populateFoodDropdown() {
  const select = document.getElementById("foodSelect");
  if (!window.allRecipes || window.allRecipes.length === 0) await loadRecipes();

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
// POPULATE CALENDAR WITH DATABASE EVENTS (0-3 HOUR SCALE)
// ===============================
async function populateCalendar() {
  if (!window.supabaseClient) return;

  // Clear existing events
  calendar.getEvents().forEach(e => e.remove());

  // Load events from database
  const data = await loadEvents();
  console.log("Loaded events from database:", data);

  if (!data || data.length === 0) {
    console.warn("No events found!");
    return;
  }

  // Ensure recipes are loaded
  if (!window.allRecipes || window.allRecipes.length === 0) {
    await loadRecipes();
  }

  // Group events by date + meal for stacking
  const eventsByDayMeal = {};
  data.forEach(item => {
    const dateStr = item.start.split("T")[0];
    const meal = item.meal.toLowerCase(); // ensure lowercase
    const key = `${dateStr}-${meal}`;
    if (!eventsByDayMeal[key]) eventsByDayMeal[key] = [];
    eventsByDayMeal[key].push(item);
  });

  // Add events to calendar
  Object.keys(eventsByDayMeal).forEach(key => {
    const [dateStr, meal] = key.split("-");
    const items = eventsByDayMeal[key];

    items.forEach((item, index) => {
      const baseHour = getMealBaseHour(meal); // 0, 1, 2
      const minutesOffset = index * 10;       // 10-min vertical stack per item

      // Calculate start and end time in 0–3 hour scale
      const start = new Date(`${dateStr}T00:00:00`);
      start.setHours(baseHour); 
      start.setMinutes(minutesOffset);

      const end = new Date(start);
      end.setMinutes(start.getMinutes() + 10); // each event 10 minutes tall

      // Find recipe name if available
      const recipe = window.allRecipes.find(r => r.RecipeID === item.RecipeID);

      calendar.addEvent({
        id: item.EVENTID,
        title: recipe ? recipe.Name : "Unknown",
        start: "2026-02-12T02:10:00",
        end: "2026-02-12T02:20:00",
        extendedProps: { meal: meal, RecipeID: item.RecipeID }
      });
    });
  });
}