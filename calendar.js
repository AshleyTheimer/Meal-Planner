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

  // ===============================
  // Modal Close Logic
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
  // Save Button Logic
  // ===============================
  saveBtn.addEventListener("click", function () {
    const selectedRadio = document.querySelector('input[name="mealItem"]:checked');

    if (selectedRadio && selectedEvent) {
      selectedEvent.setProp("title", selectedRadio.value);
    }

    closeModal();
  });

  // ===============================
  // Dropdown → Update Selected Left Item
  // ===============================
  foodSelect.addEventListener("change", function () {
    const selectedRadio = document.querySelector('input[name="mealItem"]:checked');

    if (!selectedRadio) {
      alert("Please select a food item on the left first.");
      return;
    }

    const newValue = this.value;

    // Update radio value
    selectedRadio.value = newValue;

    // Update visible label text
    const textSpan = selectedRadio.nextElementSibling;
    textSpan.textContent = newValue;
  });

  // ===============================
  // Calendar Setup
  // ===============================
  const calendarEl = document.getElementById('calendar');

  const calendar = new FullCalendar.Calendar(calendarEl, {
    initialView: 'timeGridWeek',
    height: "90vh",
    expandRows: true,
    slotMinTime: "00:00:00",
    slotMaxTime: "03:00:00",
    slotDuration: "01:00:00",
    eventOverlap: false,
    slotEventOverlap: false,
    eventMaxStack: 999,

    // Custom meal labels
    slotLabelContent: function(arg) {
      const hour = arg.date.getHours();
      if (hour === 0) return { html: "Breakfast" };
      if (hour === 1) return { html: "Lunch" };
      if (hour === 2) return { html: "Dinner" };
      return {};
    },

    // ===============================
    // Event Click
    // ===============================
    eventClick: function(info) {

      selectedEvent = info.event;

      const date = info.event.start;
      const dayName = date.toLocaleDateString('en-US', { weekday: 'long' });
      const mealType = info.event.extendedProps.meal;

      editorTitle.textContent = `${dayName} - ${mealType}`;

      // Get all events that match this meal + time
      const allEvents = calendar.getEvents();
      const matchingEvents = allEvents.filter(event =>
        event.startStr === info.event.startStr &&
        event.extendedProps.meal === mealType
      );

      // Clear left panel
      mealItemList.innerHTML = "";

      // Create radio buttons
      matchingEvents.forEach(event => {
        const label = document.createElement("label");
        label.classList.add("food-option");

        const input = document.createElement("input");
        input.type = "radio";
        input.name = "mealItem";
        input.value = event.title;

        // Pre-select the clicked event
        if (event.id === info.event.id) {
          input.checked = true;
        }

        const span = document.createElement("span");
        span.textContent = event.title;

        label.appendChild(input);
        label.appendChild(span);
        mealItemList.appendChild(label);
      });

      // Show modal
      changeMenuWindow.style.display = "block";
    },

    // ===============================
    // Sample Events
    // ===============================
    events: [
      { id: "1", title: "Pancakes", start: "2026-02-12T00:00:00", extendedProps: { meal: "breakfast" } },
      { id: "2", title: "Cereal", start: "2026-02-12T00:00:00", extendedProps: { meal: "breakfast" } },
      { id: "3", title: "Bacon", start: "2026-02-12T00:00:00", extendedProps: { meal: "breakfast" } },
      { id: "4", title: "Turkey Sandwich", start: "2026-02-12T01:00:00", extendedProps: { meal: "lunch" } },
      { id: "5", title: "Spaghetti", start: "2026-02-12T02:00:00", extendedProps: { meal: "dinner" } },
      { id: "6", title: "Meatballs", start: "2026-02-12T02:00:00", extendedProps: { meal: "dinner" } }
    ],

    // Custom event display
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
      right: 'dayGridMonth,timeGridWeek,timeGridDay,listWeek'
    }

  });

  calendar.render();

});
