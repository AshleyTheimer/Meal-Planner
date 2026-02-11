document.addEventListener('DOMContentLoaded', function () {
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

        slotLabelContent: function(arg) {
          const hour = arg.date.getHours();
          if (hour === 0) return { html: "Breakfast" };
          if (hour === 1) return { html: "Lunch" };
          if (hour === 2) return { html: "Dinner" };
          return {};
        },
		
		eventClick: function(info) {
		  const changeMenuWindow = document.getElementById("foodchangeMenuWindow");
		  const currentFood = document.getElementById("currentFood");
		  const foodSelect = document.getElementById("foodSelect");
		  const saveBtn = document.getElementById("saveFood");
		  const closeBtn = changeMenuWindow.querySelector(".close");

		  // Show changeMenuWindow
		  changeMenuWindow.style.display = "block";

		  // Show current food
		  currentFood.textContent = "Current: " + info.event.title;
		  foodSelect.value = info.event.title;

		  // Save new food
		  saveBtn.onclick = function() {
			info.event.setProp("title", foodSelect.value);
			changeMenuWindow.style.display = "none";
		  };

		  // Close button
		  closeBtn.onclick = function() {
			changeMenuWindow.style.display = "none";
		  };

		  // Close if clicking outside
		  window.onclick = function(event) {
			if (event.target == changeMenuWindow) {
			  changeMenuWindow.style.display = "none";
			}
		  };
		},


        events: [
          {
            title: "Pancakes",
            start: "2026-02-12T00:00:00",
            extendedProps: { meal: "breakfast" }
          },
          {
            title: "Cereal",
            start: "2026-02-12T00:00:00",
            extendedProps: { meal: "breakfast" }
          },
          {
            title: "Bacon",
            start: "2026-02-12T00:00:00",
            extendedProps: { meal: "breakfast" }
          },
          {
            title: "Turkey Sandwich",
            start: "2026-02-12T01:00:00",
            extendedProps: { meal: "lunch" }
          },
          {
            title: "Spaghetti",
            start: "2026-02-12T02:00:00",
            extendedProps: { meal: "dinner" }
          },
          {
            title: "Meatballs",
            start: "2026-02-12T02:00:00",
            extendedProps: { meal: "dinner" }
          }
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
          right: 'dayGridMonth, timeGridWeek, timeGridDay,listWeek'
        }
      });

      calendar.render();
    });