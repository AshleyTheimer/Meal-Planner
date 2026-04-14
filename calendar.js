// ===============================
// GLOBALS
// ===============================

let calendar;
let selectedEvent = null;
let draftChanges = [];
let isPopulating = false;
let populateTimeout = null;

// ===============================
// MEAL SLOT → CALENDAR HOUR
// ===============================

function getMealBaseHour(meal) {
  return { breakfast: 0, lunch: 1, dinner: 2 }[meal] ?? 0;
}

function formatMealEnum(meal) {
  return meal.charAt(0).toUpperCase() + meal.slice(1).toLowerCase();
}

// ===============================
// CATEGORY COLORS
// ===============================
const categoryColors = {
  breakfast: "#FFD84D",
  lunch: "#66C2FF",
  dinner: "#FF9933",
  dessert: "#FF80AA",
  side: "#66CC66",
  drink: "#9966FF"
};

// ===============================
// NOTIFY OTHER PAGES OF CHANGES
// ===============================

function notifyMealPlanChanged() {
    console.log("Notifying other pages of meal plan changes...");
    
    // Method 1: Use localStorage to trigger storage event
    localStorage.setItem('mealPlanUpdated', Date.now().toString());
    
    // Method 2: Use BroadcastChannel for modern browsers
    try {
        const broadcastChannel = new BroadcastChannel('meal_plan_updates');
        broadcastChannel.postMessage({ 
            type: 'MEAL_PLAN_CHANGED', 
            timestamp: Date.now(),
            source: 'calendar'
        });
        broadcastChannel.close();
    } catch (error) {
        console.log('BroadcastChannel not supported, using localStorage only');
    }
    
    // Method 3: Try to notify parent window if embedded
    if (window.parent && window.parent !== window) {
        try {
            window.parent.postMessage({ 
                type: 'MEAL_PLAN_CHANGED', 
                timestamp: Date.now(),
                source: 'calendar'
            }, '*');
        } catch (error) {
            console.log('Cannot post message to parent');
        }
    }
}

// ===============================
// ADD ITEM FROM DROPDOWN
// ===============================
async function addItemFromDropdown() {
  if (!selectedEvent) {
    alert("Select a meal slot first");
    return;
  }

  const recipeID = document.getElementById("foodSelect").value;
  if (!recipeID) return;

  const date = new Date(selectedEvent.start);
  const meal = selectedEvent.extendedProps.meal;

  let sectionID = selectedEvent.extendedProps.SectionID;

  if (!sectionID) {
    sectionID = await ensureSection(date, meal);
    selectedEvent.extendedProps.SectionID = sectionID;
  }

  const existingCount = calendar.getEvents().filter(e =>
    e.startStr.startsWith(date.toISOString().split("T")[0]) &&
    e.extendedProps.meal === meal
  ).length;

  const start = new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
    getMealBaseHour(meal),
    existingCount * 10
  );

  const end = new Date(start.getTime() + 600000);

  const recipe = allRecipes.find(r => r.RecipeID == recipeID);

  calendar.addEvent({
    title: recipe?.Name || "Unknown",
    start,
    end,
    backgroundColor: "#fff",
    borderColor: "#ccc",
    textColor: "#000",
    extendedProps: {
      meal,
      RecipeID: parseInt(recipeID),
      SectionID: sectionID
    }
  });

  draftChanges.push({
    type: "add",
    RecipeID: parseInt(recipeID),
    SectionID: sectionID,
    Category: meal
  });

  addMealItemToList(recipe?.Name, recipeID, sectionID, meal, start);
}

// ===============================
// PAGE LOAD
// ===============================

document.addEventListener("DOMContentLoaded", async () => {
  console.log("DOM Content Loaded");
  
  initSupabase();
  initCalendar();
  initModalControls();
  await populateCalendar();

  const foodSelect = document.getElementById("foodSelect");
  foodSelect.addEventListener("change", () => {
      addItemFromDropdown();
    });

  const categoryFilter = document.getElementById("categoryFilter");
  if (categoryFilter) {
    categoryFilter.onchange = async () => {
      await populateFoodDropdown();

      const searchText = document.getElementById("searchInput").value;
      filterRecipes(searchText);
    };
  }
  document.getElementById("searchInput").addEventListener("input", function () {
    filterRecipes(this.value);
  });
  
  //// Dropdown change event for swapping items
  //const foodSelect = document.getElementById("foodSelect");
  //if (foodSelect) {
  //  foodSelect.addEventListener("change", function() {
  //    const selectedRadio = document.querySelector('input[name="mealItem"]:checked');
  //    
  //    if (!selectedRadio) {
  //      alert("Please select a food item on the left first.");
  //      return;
  //    }
  //    
  //    // Find the parent label to get the event ID
  //    const parentLabel = selectedRadio.closest('.food-option');
  //    const eventId = parentLabel ? parentLabel.getAttribute("data-eventid") : null;
  //    
  //    if (!eventId) {
  //      alert("Could not find the selected event");
  //      return;
  //    }
  //    
  //    // Get the calendar event
  //    const calendarEvent = calendar.getEventById(eventId);
  //    if (!calendarEvent) {
  //      alert("Could not find the calendar event");
  //      return;
  //    }
  //    
  //    const newValue = this.options[this.selectedIndex].text;
  //    const recipeID = this.value;
  //    const isPlaceholder = calendarEvent.extendedProps.isPlaceholder || false;
  //    
  //    // Update the calendar event
  //    calendarEvent.setProp("title", newValue);
  //    calendarEvent.setExtendedProp("RecipeID", parseInt(recipeID));
  //    calendarEvent.setExtendedProp("isPlaceholder", false);
  //    
  //    // Update the background color (remove placeholder styling)
  //    /* calendarEvent.setProp("backgroundColor", null);
  //    calendarEvent.setProp("borderColor", null);
  //    calendarEvent.setProp("textColor", null); */
	 // 
	 // calendarEvent.setProp("backgroundColor", "#ffffff");
	 // calendarEvent.setProp("borderColor", "#ccc");
	 // calendarEvent.setProp("textColor", "#000");
	 // 
	 // /*const selectedRecipe = allRecipes.find(r => r.RecipeID == recipeID);
	 // const category = (selectedRecipe?.Category || "").toLowerCase();
	 // const color = categoryColors[category] || null;
//
	 // calendarEvent.setProp("backgroundColor", color);
	 // calendarEvent.setProp("borderColor", color);
	 // calendarEvent.setProp("textColor", "#000");
	 // calendarEvent.setExtendedProp("category", category); */
  //    
  //    // Update the radio button
  //    selectedRadio.value = recipeID;
  //    selectedRadio.removeAttribute("data-placeholder");
  //    
  //    // Update the visible text
  //    const textSpan = selectedRadio.nextElementSibling;
  //    if (textSpan && textSpan.classList.contains('item-title')) {
  //      textSpan.textContent = newValue;
  //      textSpan.style.color = "";
  //      textSpan.style.fontStyle = "";
  //    }
  //    
  //    // Remove placeholder class from parent label
  //    parentLabel.classList.remove("placeholder");
  //    
  //    // Add to draft changes for saving
  //    draftChanges.push({
  //      type: isPlaceholder ? "add" : "update",
  //      RecipeID: parseInt(recipeID),
  //      SectionID: calendarEvent.extendedProps.SectionID,
  //      Category: calendarEvent.extendedProps.meal,
  //      oldTitle: calendarEvent.title
  //    });
  //    
  //    console.log("Item swapped successfully:", newValue);
  //  });
  //}
  
  
  
  // Listen for changes from other tabs (to refresh calendar if needed)
  try {
    const broadcastChannel = new BroadcastChannel('meal_plan_updates');
    broadcastChannel.onmessage = (event) => {
      if (event.data.type === 'MEAL_PLAN_CHANGED' && event.data.source !== 'calendar') {
        console.log('Meal plan changed in another tab, refreshing calendar...');
        populateCalendar();
      }
    };
  } catch (error) {
    console.log('BroadcastChannel not supported for receiving');
  }
});

function addMealItemToList(name, recipeId, sectionID, meal, date) {
  const list = document.getElementById("mealItemList");

  const div = document.createElement("div");
  div.className = "food-option";
  div.style.backgroundColor = "#FFF2A6";
  setTimeout(() => div.style.backgroundColor = "", 1000);

  const span = document.createElement("span");
  span.textContent = name;

  const btn = document.createElement("button");
  btn.textContent = "×";

  btn.onclick = () => {
    draftChanges.push({
      type: "remove",
      RecipeID: recipeId,
      SectionID: sectionID,
      Category: meal
    });

    // remove matching event
    const event = calendar.getEvents().find(e =>
      e.extendedProps.RecipeID == recipeId &&
      e.startStr.startsWith(date.toISOString().split("T")[0]) &&
      e.extendedProps.meal === meal
    );

    if (event) event.remove();

    div.remove();
  };

  div.appendChild(span);
  div.appendChild(btn);
  list.appendChild(div);
}

// ===============================
// SUPABASE INIT
// ===============================

function initSupabase() {
  if (window.supabaseClient) return;
  window.supabaseClient = supabase.createClient(
    "https://gbbeuosxmibuhffqfpfv.supabase.co",
    "sb_publishable_8Zi3Wlxr_HmIVB5t_DolMQ_aqrNP1B1"
  );
}

// ===============================
// LOAD RECIPES FOOD DROPDOWN
// ===============================

async function populateFoodDropdown() {
  const { data, error } = await supabaseClient
    .from("RECIPES")
    .select('"RecipeID","Name","Category"')
    .order("Name");

  if (error) {
    console.error("Error loading recipes:", error);
    return;
  }
  window.allRecipes = data;
  
  const category = document.getElementById("categoryFilter").value.toLowerCase();
  const select = document.getElementById("foodSelect");
  select.innerHTML = '<option value="">Select a recipe...</option>';

  let matchCount = 0;
  
  data.forEach(r => {
    const recipeCategory = (r.Category || "").toLowerCase();
    
    if (category === "all" || category === recipeCategory) {
      matchCount++;
      const opt = document.createElement("option");
      opt.value = r.RecipeID;
      opt.textContent = r.Name;
      select.appendChild(opt);
    }
  });
  
  if (matchCount === 0) {
    const opt = document.createElement("option");
    opt.value = "";
    opt.textContent = "No recipes found for this category";
    opt.disabled = true;
    select.appendChild(opt);
  }
}

function filterRecipes(searchText) {
    const list = document.getElementById("dropdownList");
    list.innerHTML = "";

    const category = document.getElementById("categoryFilter").value.toLowerCase();

    const filtered = allRecipes.filter(r => {
        const matchesSearch = r.Name.toLowerCase().includes(searchText.toLowerCase());
        const matchesCategory =
            category === "all" || (r.Category || "").toLowerCase() === category;

        return matchesSearch && matchesCategory;
    });

    if (filtered.length === 0) {
        list.style.display = "none";
        return;
    }

    filtered.forEach(r => {
        const div = document.createElement("div");
        div.className = "dropdown-item";
        div.textContent = r.Name;

        div.onclick = () => {
            document.getElementById("foodSelect").value = r.RecipeID;

            addItemFromDropdown();

            list.style.display = "none";
            document.getElementById("searchInput").value = "";
        };

        list.appendChild(div);
    });

    list.style.display = "block";
}

// ===============================
// SEASON & WEEK CYCLE LOGIC
// ===============================

// Get first Monday of a given month/year
function getFirstMonday(year, month) {
  // month: 0-based (0=Jan, 3=Apr, 9=Oct)
  const date = new Date(year, month, 1);
  const day = date.getDay(); // 0=Sun, 1=Mon
  const daysToMonday = day === 1 ? 0 : (day === 0 ? 6 : 8 - day);
  date.setDate(1 + daysToMonday);
  return date;
}

// Get third Monday of a given month/year
function getThirdMonday(year, month) {
  const firstMonday = getFirstMonday(year, month);
  firstMonday.setDate(firstMonday.getDate() + 14); // +2 weeks = third Monday
  return firstMonday;
}

// Get Spring/Summer cycle start (first Monday of April)
function getSpringStart(year) {
  return getFirstMonday(year, 3); // April = month 3
}

// Get Fall/Winter cycle start (third Monday of October)
// But it's defined as 24 weeks before the NEXT Spring start
function getFallStartForYear(year) {
  // Fall/Winter cycle that starts in October of 'year' belongs to the Spring/Summer
  // cycle that starts in April of 'year+1'? Actually from her examples:
  // March 2025 dates belong to Fall/Winter cycle that started in Oct 2024.
  // So fallStart = springStart(year+1) - 168 days.
  const nextSpringStart = getSpringStart(year + 1);
  const fallStart = new Date(nextSpringStart);
  fallStart.setDate(fallStart.getDate() - 168); // 168 days = 24 weeks
  return fallStart;
}

const SEASONS = [
  {
    name: "Spring/Summer",
    startMonth: 3, // April (0-based = March index, but we’ll normalize below)
    startDay: 1,
    weeks: 16
  },
  {
    name: "Fall/Winter",
    startMonth: 9, // October
    startDay: 1,
    weeks: 16
  }
];

function getMonday(date) {
  const d = new Date(date);
  const day = d.getDay(); // 0 = Sunday
  const diff = day === 0 ? -6 : 1 - day; // shift to Monday
  d.setDate(d.getDate() + diff);
  d.setHours(0, 0, 0, 0);
  return d;
}


function getSeasonForDate(date) {
  const monday = getMonday(date); // ensure we work with Mondays only

  // Find the most recent Spring/Summer or Fall/Winter cycle start
  const year = monday.getFullYear();
  const springStartThisYear = getSpringStart(year);
  const springStartNextYear = getSpringStart(year + 1);
  const fallStartThisYear = getFallStartForYear(year); // starts Oct of previous year? Let's derive properly.

  // Actually fallStart for a given Monday: the fall cycle that covers it
  // is the one that started 24 weeks before the next spring start.
  // So we can compute candidate starts and pick the latest one <= monday.
  const candidates = [
    { name: "Spring/Summer", start: springStartThisYear },
    { name: "Spring/Summer", start: springStartNextYear },
    { name: "Fall/Winter", start: getFallStartForYear(year) },
    { name: "Fall/Winter", start: getFallStartForYear(year - 1) } // needed for early spring dates?
  ];

  // Remove duplicates and sort descending
  let validStarts = candidates.filter(c => c.start <= monday);
  if (validStarts.length === 0) return { seasonName: "Out of cycle", weekNumber: 0 };

  // Take the most recent cycle start
  validStarts.sort((a,b) => b.start - a.start);
  const cycle = validStarts[0];

  const weeksSinceStart = Math.floor((monday - cycle.start) / (7 * 24 * 60 * 60 * 1000));
  const blockIndex = Math.floor(weeksSinceStart / 4);     // which 4-week block
  const weekNumber = (weeksSinceStart % 4) + 1;           // 1-4 within block

  return {
    seasonName: cycle.name,
    weekNumber: weekNumber
  };
}


function updateCalendarTitle() {
  if (!calendar) return;

  const currentDate = calendar.getDate();
  const { seasonName, weekNumber } = getSeasonForDate(currentDate);

  const view = calendar.view;
  const start = new Date(view.activeStart);
  const end = new Date(view.activeEnd);

  // ⚠️ Fix: activeEnd is exclusive → subtract 1 day
  end.setDate(end.getDate() - 1);

  const formatMonthDay = (date) =>
    date.toLocaleDateString("en-US", { month: "short", day: "numeric" });

  let rangeStr;

  if (start.getFullYear() === end.getFullYear()) {
    rangeStr = `${formatMonthDay(start)} – ${formatMonthDay(end)}, ${start.getFullYear()}`;
  } else {
    rangeStr = `${formatMonthDay(start)}, ${start.getFullYear()} – ${formatMonthDay(end)}, ${end.getFullYear()}`;
  }

  const newTitle = `${rangeStr}\n<div style="font-size:0.6em;">${seasonName} Cycle: Week ${weekNumber}</div>`;


  const titleEl = document.querySelector(".fc-toolbar-title");
  if (titleEl) {
    titleEl.innerHTML = newTitle;
  }
}

// ===============================
// CALENDAR SETUP
// ===============================

function initCalendar() {
  calendar = new FullCalendar.Calendar(document.getElementById("calendar"), {
    initialView: "timeGridWeek",
    allDaySlot: false,
    height: "90vh",
    expandRows: true,
    displayEventTime: false,
    firstDay: 1,
    slotMinTime: "00:00:00",
    slotMaxTime: "03:00:00",
    slotDuration: "01:00:00",
	
	slotEventOverlap: false,
	
    headerToolbar: {
      left: "prev,next today",
      center: "title",
      right: "timeGridWeek,dayGridMonth specialDietsButton"
    },
    customButtons: {
      specialDietsButton: {
        text: "Special Diets",
        click: function() {
          window.location.href = "special_diets.html";
        }
      }
    },
    slotLabelContent: arg => {
      const h = arg.date.getHours();
      if (h === 0) return { html: "Breakfast" };
      if (h === 1) return { html: "Lunch" };
      if (h === 2) return { html: "Dinner" };
    },
    eventClick: onEventClick,
    dateClick: onDateClick,
    datesSet: () => {
      if (populateTimeout) clearTimeout(populateTimeout);
      populateTimeout = setTimeout(() => populateCalendar(), 100);
	  updateCalendarTitle();
    },
	
	slotLaneClassNames: function(arg) {
		const hour = arg.date.getHours();

		if (hour === 0) return ["breakfast-slot"];
		if (hour === 1) return ["lunch-slot"];
		if (hour === 2) return ["dinner-slot"];
	},
  });
  calendar.render();
  updateCalendarTitle();
}

// ===============================
// MODAL CONTROLS
// ===============================

function openModal() { 
  document.getElementById("foodchangeMenuWindow").style.display = "block"; 
  populateFoodDropdown(); 
}

function closeModal() { 
  saveMenuChanges();
  document.getElementById("foodchangeMenuWindow").style.display = "none"; 
  document.getElementById("searchInput").value = "";
  document.getElementById("mealItemList").innerHTML = "";
  selectedEvent = null; 
}

function initModalControls() {
  const modal = document.getElementById("foodchangeMenuWindow");
  modal.querySelector(".close").onclick = closeModal;
  
  const cancelBtn = document.getElementById("cancelMenu");
  if (cancelBtn) {
    cancelBtn.onclick = closeModal;
  }
  
  window.onclick = e => { 
    if (e.target === modal) closeModal(); 
  };
}

// ===============================
// EVENT CLICK
// ===============================

function switchMealToUppercase(meal) {
  if (!meal) return "";
  return meal.charAt(0).toUpperCase() + meal.slice(1).toLowerCase();
}

function onEventClick(info) {
  selectedEvent = info.event;

  const date = selectedEvent.start;
  const dayName = date.toLocaleDateString("en-US", { weekday: "long" });
  const meal = selectedEvent.extendedProps.meal;

  document.getElementById("editorTitle").textContent =
    `Edit ${meal} for ${dayName}`;

  buildLeftPanel(date, meal);
  openModal();
}

// ===============================
// EMPTY SLOT CLICK
// ===============================

function onDateClick(info) {
  const clickedDate = info.date;

  let meal;
  switch (clickedDate.getHours()) {
    case 0: meal = "breakfast"; break;
    case 1: meal = "lunch"; break;
    case 2: meal = "dinner"; break;
  }
  if (!meal) return;

  const dayName = clickedDate.toLocaleDateString("en-US", { weekday: "long" });

  document.getElementById("editorTitle").textContent =
    `${dayName} - ${meal}`;

  // ✅ THIS IS THE KEY
  selectedEvent = {
    start: clickedDate,
    startStr: clickedDate.toISOString(),
    extendedProps: {
      meal: meal,
      SectionID: null
    }
  };

  buildLeftPanel(clickedDate, meal);
  openModal();
}

// ===============================
// BUILD LEFT PANEL WITH RADIOS
// ===============================
function buildLeftPanel(date, meal) {
  const list = document.getElementById("mealItemList");
  list.innerHTML = "";

  const dateStr = date.toISOString().split("T")[0];

  const events = calendar.getEvents()
    .filter(e => e.startStr.startsWith(dateStr) && e.extendedProps.meal === meal);

  events.forEach(event => {
    const div = document.createElement("div");
    div.className = "food-option";

    const span = document.createElement("span");
    span.textContent = event.title;

    const btn = document.createElement("button");
    btn.textContent = "×";

    btn.onclick = () => {
      const recipeID = event.extendedProps.RecipeID;
      const sectionID = event.extendedProps.SectionID;

      if (recipeID && sectionID) {
        draftChanges.push({
          type: "remove",
          RecipeID: recipeID,
          SectionID: sectionID,
          Category: event.extendedProps.meal
        });
      }

      event.remove();
      div.remove();
    };

    div.appendChild(span);
    div.appendChild(btn);
    list.appendChild(div);
  });

  if (events.length === 0) {
    const msg = document.createElement("div");
    msg.textContent = "No items yet. Add one below.";
    list.appendChild(msg);
  }
}

// ===============================
// LOAD MENU SECTIONS
// ===============================

async function loadMenuSections() {
  // Load regular menu sections
  const { data, error } = await supabaseClient
    .from("MENU_SECTION")
    .select(`
      SectionID,
      Month,
      Day,
      MealTime,
      MENU_ITEMS(
        RecipeID,
        RECIPES(Name, Category)
      )
    `);
  if (error) { 
    console.error("Error loading menu sections:", error); 
    return []; 
  }

  // Load breakfast sections
  const breakfast = await loadBreakfastSections();
  console.log("Loaded breakfast sections:", breakfast.length);
  
  // Combine both
  return [...breakfast, ...data];
}

// ===============================
// POPULATE CALENDAR
// ===============================

async function populateCalendar() {
  if (isPopulating) return;
  isPopulating = true;

  try {
    calendar.getEvents().forEach(e => e.remove());
    const sections = await loadMenuSections();
    const currentViewDate = calendar.getDate();
    const year = currentViewDate.getFullYear();

    sections.forEach(section => {
      const meal = section.MealTime.toLowerCase();
      const baseHour = getMealBaseHour(meal);

      section.MENU_ITEMS?.forEach((item, index) => {
        const start = new Date(year, section.Month-1, section.Day, baseHour, index*10);
        const end = new Date(start.getTime() + 600000);

		calendar.addEvent({
			id: `${section.SectionID}-${item.RecipeID}`,
			title: item.RECIPES?.Name || "Unknown",
			start,
			end,
			backgroundColor: "#ffffff",
			borderColor: "#ccc",
			textColor: "#000",
			//backgroundColor: color,
			//borderColor: color,
			//textColor: "#000",
			extendedProps: { 
				meal, 
				RecipeID: item.RecipeID, 
				SectionID: section.SectionID,
				isPlaceholder: false,
				//category: recipeCategory
			}
		});
      });
    });
  } finally {
    isPopulating = false;
  }
}

// ===============================
// ENSURE SECTION EXISTS
// ===============================

async function ensureSection(date, meal) {
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const enumMeal = formatMealEnum(meal);
  
  console.log(`Ensuring section for ${month}/${day} - ${enumMeal}`);

  // Handle breakfast differently (uses SAVED_MEAL_PLANS)
  if (meal === "breakfast") {
    // map day of week to DayID (0 = Monday, 6 = Sunday)
    const dayOfWeek = date.getDay(); // 0 = Sunday
    const dayID = dayOfWeek === 0 ? 6 : dayOfWeek - 1; // Convert to Monday=0, Sunday=6
    
    console.log("DayID:", dayID);

    // check if SAVED_MEAL_PLANS exists
    const { data: existingPlan, error: planError } = await supabaseClient
      .from("SAVED_MEAL_PLANS")
      .select("DietSectionID")
      .eq("Category", enumMeal)
      .eq("DayID", dayID)
      .maybeSingle();
      
    if (planError) {
      console.error("Error checking SAVED_MEAL_PLANS:", planError);
    }

    if (existingPlan) {
      console.log("Found existing plan:", existingPlan.DietSectionID);
      return existingPlan.DietSectionID;
    }

    // create new
    console.log("Creating new SAVED_MEAL_PLANS");
    const { data: newPlan, error: insertError } = await supabaseClient
      .from("SAVED_MEAL_PLANS")
      .insert({ DietID: 1, Category: enumMeal, DayID: dayID })
      .select("DietSectionID")
      .single();
      
    if (insertError) {
      console.error("Error creating SAVED_MEAL_PLANS:", insertError);
      throw insertError;
    }

    console.log("New plan created:", newPlan.DietSectionID);
    return newPlan.DietSectionID;
    
  } else {
    // Regular MENU_SECTION logic for lunch/dinner
    const { data: existingSection, error: sectionError } = await supabaseClient
      .from("MENU_SECTION")
      .select("SectionID")
      .eq("Month", month)
      .eq("Day", day)
      .eq("MealTime", enumMeal)
      .maybeSingle();
      
    if (sectionError) {
      console.error("Error checking MENU_SECTION:", sectionError);
    }

    if (existingSection) {
      console.log("Found existing section:", existingSection.SectionID);
      return existingSection.SectionID;
    }

    console.log("Creating new MENU_SECTION");
    const { data: newSection, error: insertError } = await supabaseClient
      .from("MENU_SECTION")
      .insert({ Month: month, Day: day, MealTime: enumMeal })
      .select("SectionID")
      .single();
      
    if (insertError) {
      console.error("Error creating MENU_SECTION:", insertError);
      throw insertError;
    }

    console.log("New section created:", newSection.SectionID);
    return newSection.SectionID;
  }
}

// ===============================
// LOAD BREAKFAST
// ===============================

function getDateOfWeek(dayID, weekOffset = 0) {
  const now = new Date();

  // Start from this week's Monday
  const monday = new Date(now);
  const diff = monday.getDay() === 0 ? -6 : 1 - monday.getDay(); // Monday = 0
  monday.setDate(monday.getDate() + diff);

  // Add week offset first
  monday.setDate(monday.getDate() + weekOffset * 7);

  // Then add the day in the week
  monday.setDate(monday.getDate() + dayID);

  return monday;
}



async function loadBreakfastSections() {
  const { data, error } = await supabaseClient
    .from("SAVED_MEAL_PLANS")
    .select(`
      DietSectionID,
      DayID,
      SAVED_SECTIONS(
        RecipeID,
        RECIPES(Name, Category)
      )
    `)
    .eq("Category", "Breakfast");

  if (error) { 
    console.error("Error loading breakfast:", error); 
    return []; 
  }

  const weeksToLoad = 6;
  const result = [];

  data.forEach(plan => {
    for (let week = 0; week < weeksToLoad; week++) {
      const date = getDateOfWeek(plan.DayID, week); // Modified function below
      result.push({
        SectionID: `breakfast-${plan.DietSectionID}-week${week}`,
        Day: date.getDate(),
        Month: date.getMonth() + 1,
        Year: date.getFullYear(),
        MealTime: "Breakfast",
        MENU_ITEMS: plan.SAVED_SECTIONS.map(item => ({
          RecipeID: item.RecipeID,
          RECIPES: { Name: item.RECIPES?.Name || "Unknown" }
        }))
      });
    }
  });

  return result;
}

// ===============================
// SAVE CHANGES
// ===============================

async function saveMenuChanges() {
  // Filter out invalid changes
  const realChanges = draftChanges.filter(change =>
    change.type !== "placeholder" && change.RecipeID
  );

  if (realChanges.length === 0) {
    const hasPlaceholders = calendar.getEvents().some(
      e => e.extendedProps.isPlaceholder
    );

    if (hasPlaceholders) {
      alert("Please replace all placeholders with real recipes before saving.");
      return;
    }

    alert("No real changes to save.");
    return;
  }

  const errors = [];
  const uniqueChanges = [];
  const seen = new Set();

  realChanges.forEach(change => {
    const key = `${change.type}-${change.SectionID}-${change.RecipeID}`;
    if (!seen.has(key)) {
      seen.add(key);
      uniqueChanges.push(change);
    }
  });

  for (const change of uniqueChanges) {
    try {
      const isBreakfast = change.Category === "breakfast";
      const table = isBreakfast ? "SAVED_SECTIONS" : "MENU_ITEMS";
      const idField = isBreakfast ? "DietSectionID" : "SectionID";

      // ✅ Ensure SectionID exists for adds/updates
      if ((change.type === "add" || change.type === "update") && !change.SectionID) {
        const date = new Date(selectedEvent.start);
        change.SectionID = await ensureSection(date, change.Category);
      }

      // ===============================
      // REMOVE
      // ===============================
      if (change.type === "remove") {
        if (!change.SectionID) {
          console.warn("Skipping delete — missing SectionID:", change);
          continue;
        }
        
        let sectionID = change.SectionID;

        // ✅ FIX: convert "breakfast-145" → 145
        if (typeof sectionID === "string" && sectionID.startsWith("breakfast-")) {
          sectionID = parseInt(sectionID.replace("breakfast-", ""));
        }

        const { error } = await supabaseClient
          .from(table)
          .delete()
          .eq(idField, sectionID)
          .eq("RecipeID", change.RecipeID);

        if (error) {
          console.error("Delete failed:", error);
          errors.push(error);
        }

        continue;
      }

      // ===============================
      // ADD / UPDATE
      // ===============================
      if (change.type === "add" || change.type === "update") {
        const { data: existing } = await supabaseClient
          .from(table)
          .select(`${idField}, RecipeID`)
          .eq(idField, change.SectionID)
          .eq("RecipeID", change.RecipeID)
          .maybeSingle();

        if (!existing) {
          const payload = isBreakfast
            ? { DietSectionID: change.SectionID, RecipeID: change.RecipeID }
            : { SectionID: change.SectionID, RecipeID: change.RecipeID };

          const { error } = await supabaseClient
            .from(table)
            .insert(payload);

          if (error) {
            console.error("Insert failed:", error);
            errors.push(error);
          }
        }
      }

    } catch (err) {
      console.error("Unexpected error:", err);
      errors.push(err);
    }
  }

  // ===============================
  // FINAL RESULT
  // ===============================
  if (errors.length === 0) {
    draftChanges = [];
    await populateCalendar();
    alert("Menu saved successfully!");
    //closeModal();

    notifyMealPlanChanged();
  } else {
    console.error("Errors saving:", errors);
    alert("Some changes failed. Check console for details.");
  }
}