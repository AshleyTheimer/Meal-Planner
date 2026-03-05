// ===============================
// GLOBALS
// ===============================

let calendar;
let selectedEvent = null;
let draftChanges = []; // pending changes before save

// ===============================
// MEAL SLOT → CALENDAR HOUR
// ===============================

function getMealBaseHour(meal) {
  return { breakfast: 0, lunch: 1, dinner: 2 }[meal] ?? 0;
}

// Helper: format meal for DB enum
function formatMealEnum(meal) {
  return meal.charAt(0).toUpperCase() + meal.slice(1);
}

// ===============================
// PAGE LOAD
// ===============================

document.addEventListener("DOMContentLoaded", async function () {
  initSupabase();
  initCalendar();
  initModalControls();

  await loadRecipes();
  await populateCalendar();
});

document.getElementById("saveMenu").addEventListener("click", async () => {
  await saveMenuChanges();
});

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

    headerToolbar: {
      left: "prev,next today",
      center: "title",
      right: "timeGridWeek,dayGridMonth"
    },

    slotLabelContent: arg => {
      const h = arg.date.getHours();
      if (h === 0) return { html: "Breakfast" };
      if (h === 1) return { html: "Lunch" };
      if (h === 2) return { html: "Dinner" };
    },

    eventClick: onEventClick,
    dateClick: onDateClick
  });

  calendar.render();
}

// ===============================
// EVENT CLICK
// ===============================

function onEventClick(info) {
  selectedEvent = info.event;

  const date = selectedEvent.start;
  const dayName = date.toLocaleDateString("en-US", { weekday: "long" });
  const meal = selectedEvent.extendedProps.meal;

  document.getElementById("editorTitle").textContent = `${dayName} - ${meal}`;

  buildLeftPanel(date.toISOString().split("T")[0], meal);

  openModal();
}

// ===============================
// EMPTY SLOT CLICK
// ===============================

function onDateClick(info) {
  const clickedDate = info.date;
  const hour = clickedDate.getHours();

  let meal;
  if (hour === 0) meal = "breakfast";
  if (hour === 1) meal = "lunch";
  if (hour === 2) meal = "dinner";
  if (!meal) return;

  const dayName = clickedDate.toLocaleDateString("en-US", { weekday: "long" });
  document.getElementById("editorTitle").textContent = `${dayName} - ${meal}`;

  selectedEvent = {
    start: clickedDate,
    startStr: clickedDate.toISOString(),
    extendedProps: { meal: meal, SectionID: null }
  };

  buildLeftPanel(clickedDate.toISOString().split("T")[0], meal);

  openModal();
}

// ===============================
// LOAD MENU DATA
// ===============================

async function loadMenuSections() {
  const { data, error } = await supabaseClient
    .from("MENU_SECTION")
    .select(`
      SectionID,
      Month,
      Day,
      MealTime,
      MENU_ITEMS(
        RecipeID,
        RECIPES(Name)
      )
    `)
    .order("Month")
    .order("Day");

  if (error) {
    console.error(error);
    return [];
  }
  return data;
}

// ===============================
// POPULATE CALENDAR
// ===============================

async function populateCalendar() {
  calendar.getEvents().forEach(e => e.remove());

  const sections = await loadMenuSections();
  const year = new Date().getFullYear();

  sections.forEach(section => {
    const meal = section.MealTime.toLowerCase();
    const baseHour = getMealBaseHour(meal);
    const dateStr = `${year}-${String(section.Month).padStart(2, "0")}-${String(section.Day).padStart(2, "0")}`;

    section.MENU_ITEMS?.forEach((item, index) => {
      const start = new Date(`${dateStr}T00:00:00`);
      start.setHours(baseHour);
      start.setMinutes(index * 10);

      const end = new Date(start);
      end.setMinutes(start.getMinutes() + 10);

      calendar.addEvent({
        id: `${section.SectionID}-${item.RecipeID}`,
        title: item.RECIPES?.Name || "Unknown",
        start,
        end,
        extendedProps: {
          meal,
          RecipeID: item.RecipeID,
          SectionID: section.SectionID
        }
      });
    });
  });
}

// ===============================
// LEFT PANEL BUILD
// ===============================

function buildLeftPanel(dateStr, meal) {
  const list = document.getElementById("mealItemList");
  list.innerHTML = "";

  const events = calendar
    .getEvents()
    .filter(e => e.startStr.startsWith(dateStr) && e.extendedProps.meal === meal);

  events.forEach(event => {
    const label = document.createElement("label");
    label.className = "food-option";

    const span = document.createElement("span");
    span.textContent = event.title;

    const remove = document.createElement("button");
    remove.textContent = "×";

    remove.onclick = () => {
      draftChanges.push({
        type: "remove",
        RecipeID: event.extendedProps.RecipeID,
        SectionID: event.extendedProps.SectionID
      });
      event.remove();
      buildLeftPanel(dateStr, meal);
    };

    label.append(span, remove);
    list.appendChild(label);
  });
}

// ===============================
// MODAL CONTROLS
// ===============================

function initModalControls() {
  const modal = document.getElementById("foodchangeMenuWindow");
  modal.querySelector(".close").onclick = closeModal;
  window.onclick = e => { if (e.target === modal) closeModal(); };
}

function openModal() {
  document.getElementById("foodchangeMenuWindow").style.display = "block";
  populateFoodDropdown();
}

function closeModal() {
  document.getElementById("foodchangeMenuWindow").style.display = "none";
  selectedEvent = null;
}

// ===============================
// LOAD RECIPES
// ===============================

window.allRecipes = [];

async function loadRecipes() {
  const { data, error } = await supabaseClient
    .from("RECIPES")
    .select("RecipeID,Name")
    .order("Name");

  if (error) return console.error(error);

  window.allRecipes = data;
}

// ===============================
// FOOD DROPDOWN
// ===============================

function populateFoodDropdown() {
  const select = document.getElementById("foodSelect");
  select.innerHTML = '<option value="">Select recipe...</option>';
  window.allRecipes.forEach(r => {
    const opt = document.createElement("option");
    opt.value = r.RecipeID;
    opt.textContent = r.Name;
    select.appendChild(opt);
  });
}

// ===============================
// ADD ITEM (DRAFT)
// ===============================

document.getElementById("addItem").addEventListener("click", async () => {
  if (!selectedEvent) return;

  const recipeID = document.getElementById("foodSelect").value;
  if (!recipeID) return alert("Select a recipe first");

  const date = new Date(selectedEvent.start);
  let meal = selectedEvent.extendedProps.meal;

  // Convert to proper enum case if needed (check DB enum values: 'Breakfast', 'Lunch', 'Dinner')
  const enumMeal = meal.charAt(0).toUpperCase() + meal.slice(1).toLowerCase();

  let sectionID = selectedEvent.extendedProps.SectionID;
  const month = date.getMonth() + 1;
  const day = date.getDate();

  // ------------------------------
  // CHECK OR CREATE MENU SECTION
  // ------------------------------
  try {
    // Look for an existing section
    const { data: existingSection, error: checkError } = await supabaseClient
      .from("MENU_SECTION")
      .select("SectionID")
      .eq("Month", month)
      .eq("Day", day)
      .eq("MealTime", enumMeal)
      .single();

    if (checkError && checkError.code !== "PGRST116") {
      // PGRST116 = no rows found (not an error)
      throw checkError;
    }

    if (existingSection) {
      sectionID = existingSection.SectionID;
    } else {
      // Create new section
      const { data: newSection, error: insertError } = await supabaseClient
        .from("MENU_SECTION")
        .insert({ Month: month, Day: day, MealTime: enumMeal })
        .select("SectionID")
        .single();

      if (insertError) throw insertError;

      sectionID = newSection.SectionID;
    }

    selectedEvent.extendedProps.SectionID = sectionID;

  } catch (err) {
    console.error("Failed to get or create section:", err);
    return alert("Failed to get or create meal section. Check DB schema and enum values!");
  }

  // ------------------------------
  // ADD EVENT TO CALENDAR
  // ------------------------------
  const start = new Date(selectedEvent.start);
  start.setMinutes(Math.random() * 50);
  const end = new Date(start.getTime() + 10 * 60 * 1000); // 10 min

  const recipe = window.allRecipes.find(r => r.RecipeID == recipeID);

  calendar.addEvent({
    title: recipe?.Name || "Unknown",
    start,
    end,
    extendedProps: { meal, RecipeID: recipeID, SectionID: sectionID }
  });

  // ------------------------------
  // ADD TO DRAFT CHANGES
  // ------------------------------
  draftChanges.push({ type: "add", RecipeID: recipeID, SectionID: sectionID });

  // REFRESH LEFT PANEL
  buildLeftPanel(start.toISOString().split("T")[0], meal);
});

async function saveMenuChanges() {
  if (draftChanges.length === 0) {
    return alert("No changes to save.");
  }

  const errors = [];

  for (const change of draftChanges) {
    try {
      if (change.type === "remove") {
        const { error } = await supabaseClient
          .from("MENU_ITEMS")
          .delete()
          .eq("SectionID", change.SectionID)
          .eq("RecipeID", change.RecipeID);
        if (error) errors.push(error);
      }

      if (change.type === "add") {
        const { error } = await supabaseClient
          .from("MENU_ITEMS")
          .insert({
            SectionID: change.SectionID,
            RecipeID: change.RecipeID
          });
        if (error) errors.push(error);
      }
    } catch (err) {
      errors.push(err);
    }
  }

  if (errors.length === 0) {
    draftChanges = [];
    await populateCalendar();
    alert("Menu saved successfully!");
  } else {
    console.error("Failed to save some changes:", errors);
    alert("Some changes could not be saved. Check the console for details.");
  }
}