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
// PAGE LOAD
// ===============================

document.addEventListener("DOMContentLoaded", async () => {
  initSupabase();
  initCalendar();
  initModalControls();
  populateFoodDropdown();

  const saveBtn = document.getElementById("saveMenu");
  if (saveBtn) saveBtn.addEventListener("click", saveMenuChanges);

  const categoryFilter = document.getElementById("categoryFilter");
  categoryFilter.addEventListener("change", async () => {
    populateFoodDropdown();
  });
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
// FOOD DROPDOWN
// ===============================

async function populateFoodDropdown() {
  const { data, error } = await supabaseClient
    .from("RECIPES")
    .select('"RecipeID","Name","Category","BaseServings"')
    .order("Name");

  
  const category = document.getElementById("categoryFilter").value.toLowerCase();
  const select = document.getElementById("foodSelect");
  select.innerHTML = '<option value="">Select a recipe...</option>';

  console.log("Selected category filter:", category);

  data.forEach(r => {
    const recipeCategory = r.Category.toLowerCase();
    console.log(`Checking recipe: ${r.Name}, Category: ${recipeCategory}, BaseServings: ${r.BaseServings}`);

    if (category === recipeCategory || category === "all") {
      const opt = document.createElement("option");
      opt.value = r.RecipeID;
      opt.textContent = r.Name;
      select.appendChild(opt);
    }
  });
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
      right: "timeGridWeek,dayGridMonth specialDietsButton" // ← added here
    },
    customButtons: {
      specialDietsButton: {          // ← define the button
        text: "Special Diets",
        click: function() {
          window.location.href = "special_diets.html"; // navigate to your page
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
    }
  });
  calendar.render();
}

function switchmealToUppercase(meal) {
  if (meal === "breakfast") return "Breakfast";
  if (meal === "lunch") return "Lunch";
  if (meal === "dinner") return "Dinner";
}

// ===============================
// EVENT CLICK
// ===============================

function onEventClick(info) {
  selectedEvent = info.event;
  const date = selectedEvent.start;
  const dayName = date.toLocaleDateString("en-US", { weekday: "long" });
  const meal = selectedEvent.extendedProps.meal;
  
  const categoryFilter = document.getElementById("categoryFilter");
  if (categoryFilter) categoryFilter.value = switchmealToUppercase(meal);
  console.log("set filter to:", switchmealToUppercase(meal));
  
  document.getElementById("editorTitle").textContent = `${dayName} - ${meal}`;
  buildLeftPanel(date.toISOString().split("T")[0], meal);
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
  document.getElementById("editorTitle").textContent = `${dayName} - ${meal}`;
  selectedEvent = {
    start: clickedDate,
    startStr: clickedDate.toISOString(),
    extendedProps: { meal, SectionID: null }
  };
  
  const categoryFilter = document.getElementById("categoryFilter");
  if (categoryFilter) categoryFilter.value = switchmealToUppercase(meal);
  console.log("set filter to:", switchmealToUppercase(meal));
  
  buildLeftPanel(clickedDate.toISOString().split("T")[0], meal);
  openModal();
}

// ===============================
// WEEK HELPER
// ===============================

function getDateOfWeek(dayID) {
  const now = new Date();
  const monday = new Date(now);
  const diff = now.getDay() === 0 ? -6 : 1 - now.getDay();
  monday.setDate(now.getDate() + diff);
  const target = new Date(monday);
  target.setDate(monday.getDate() + dayID);
  return target;
}

// ===============================
// LOAD BREAKFAST
// ===============================

async function loadBreakfastSections() {
  const { data, error } = await supabaseClient
    .from("SAVED_MEAL_PLANS")
    .select(`
      DietSectionID,
      DayID,
      SAVED_SECTIONS(
        RecipeID,
        RECIPES(Name)
      )
    `)
    .eq("Category","Breakfast");

  if (error) { console.error(error); return []; }

  return data.map(plan => {
    const date = getDateOfWeek(plan.DayID);
    return {
      SectionID: `breakfast-${plan.DietSectionID}`,
      Day: date.getDate(),
      Month: date.getMonth()+1,
      MealTime: "Breakfast",
      MENU_ITEMS: plan.SAVED_SECTIONS.map(item => ({
        RecipeID: item.RecipeID,
        RECIPES: { Name: item.RECIPES?.Name || "Unknown" }
      }))
    };
  });
}

// ===============================
// LOAD MENU SECTIONS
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
    `);
  if (error) { console.error(error); return []; }

  const breakfast = await loadBreakfastSections();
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
    const year = new Date().getFullYear();

    sections.forEach(section => {
      const meal = section.MealTime.toLowerCase();
      const baseHour = getMealBaseHour(meal);

      section.MENU_ITEMS?.forEach((item, index) => {
        const start = new Date(year, section.Month-1, section.Day, baseHour, index*10);
        const end = new Date(start.getTime() + 600000);

        calendar.addEvent({
          id: `${section.SectionID}-${item.RecipeID}`,
          title: item.RECIPES?.Name || "Unknown",
          start, end,
          extendedProps: { meal, RecipeID: item.RecipeID, SectionID: section.SectionID }
        });
      });
    });
  } finally {
    isPopulating = false;
  }
}

// ===============================
// LEFT PANEL
// ===============================

function buildLeftPanel(dateStr, meal) {
  const list = document.getElementById("mealItemList");
  list.innerHTML = "";

  const events = calendar.getEvents()
    .filter(e => e.startStr.startsWith(dateStr) && e.extendedProps.meal === meal);

  events.forEach(event => {
    const label = document.createElement("label");
    label.className = "food-option";
    label.setAttribute("data-recipeid", event.extendedProps.RecipeID);

    const span = document.createElement("span");
    span.textContent = event.title;

    const remove = document.createElement("button");
    remove.textContent = "×";
    remove.onclick = () => {
      draftChanges.push({
        type: "remove",
        RecipeID: event.extendedProps.RecipeID,
        SectionID: event.extendedProps.SectionID,
        Category: meal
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

//// ===============================
//// LOAD RECIPES
//// ===============================
//
//window.allRecipes = [];
//async function loadRecipes() {
//  const { data, error } = await supabaseClient
//    .from("RECIPES")
//    .select('"RecipeID","Name","Category","BaseServings"')
//    .order("Name");
//  
//  if (error) return console.error(error);
//  console.log("Raw Supabase data:", data);
//  
//  window.allRecipes = data;
//
//  // 🔹 Debug: print categories
//  console.log("All recipes loaded:");
//  window.allRecipes.forEach(r => {
//    console.log(`RecipeID: ${r.RecipeID}, Name: ${r.Name}, Category: ${r.Category}`);
//  });
//}
//
//// ===============================
//// FOOD DROPDOWN
//// ===============================
//// Make sure the dropdown updates whenever the category changes
//document.getElementById("categoryFilter").addEventListener("change", async () => {
//    await loadRecipes();  // wait for fetch to finish
//    populateFoodDropdown();
//});
//
//function populateFoodDropdown() {
//  const category = document.getElementById("categoryFilter").value.toLowerCase(); 
//  const select = document.getElementById("foodSelect");
//  select.innerHTML = '<option value="">Select a recipe...</option>';
//
//  console.log("Selected category filter:", category); // 🔹 Debug
//
//  window.allRecipes.forEach(r => {
//    const recipeCategory = (r.Category || "").toLowerCase();
//    console.log(`Checking recipe: ${r.Name}, Category: ${r.BaseServings}`); // 🔹 Debug
//
//    if (category === recipeCategory || category === "all") {
//      const opt = document.createElement("option");
//      opt.value = r.RecipeID;
//      opt.textContent = r.Name;
//      select.appendChild(opt);
//    }
//  });
//}

// ===============================
// ENSURE SECTION EXISTS
// ===============================

async function ensureSection(date, meal) {
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const enumMeal = formatMealEnum(meal);

  if (meal === "breakfast") {
    // map day of week to DayID
    const dayName = date.getDay(); // 0 = Sunday
    const dayID = dayName === 0 ? 6 : dayName - 1; // match your getDateOfWeek()

    // check if SAVED_MEAL_PLANS exists
    const { data: existingPlan } = await supabaseClient
      .from("SAVED_MEAL_PLANS")
      .select("DietSectionID")
      .eq("Category", enumMeal)
      .eq("DayID", dayID)
      .maybeSingle();

    if (existingPlan) return existingPlan.DietSectionID;

    // create new
    const { data: newPlan } = await supabaseClient
      .from("SAVED_MEAL_PLANS")
      .insert({ DietID: 1, Category: enumMeal, DayID: dayID }) // replace DietID with your default
      .select("DietSectionID")
      .single();

    return newPlan.DietSectionID;
  } else {
    // existing MENU_SECTION logic for lunch/dinner
    const { data: existingSection } = await supabaseClient
      .from("MENU_SECTION")
      .select("SectionID")
      .eq("Month", month)
      .eq("Day", day)
      .eq("MealTime", enumMeal)
      .maybeSingle();

    if (existingSection) return existingSection.SectionID;

    const { data: newSection } = await supabaseClient
      .from("MENU_SECTION")
      .insert({ Month: month, Day: day, MealTime: enumMeal })
      .select("SectionID")
      .single();

    return newSection.SectionID;
  }
}

// ===============================
// ADD ITEM
// ===============================

document.getElementById("addItem").addEventListener("click", async () => {
  if (!selectedEvent) return;
  const recipeID = document.getElementById("foodSelect").value;
  if (!recipeID) return alert("Select a recipe");

  const date = new Date(selectedEvent.start);
  const meal = selectedEvent.extendedProps.meal;
  let sectionID = selectedEvent.extendedProps.SectionID;

  if (!sectionID) {
    sectionID = await ensureSection(date, meal);
    selectedEvent.extendedProps.SectionID = sectionID;
  }

  const start = new Date(date.getFullYear(), date.getMonth(), date.getDate(), getMealBaseHour(meal), Math.floor(Math.random() * 50));
  const end = new Date(start.getTime() + 600000);

  const recipe = window.allRecipes.find(r => r.RecipeID == recipeID);

  calendar.addEvent({
    id: `${sectionID}-${recipeID}-${date.getFullYear()}`,
    title: recipe?.Name || "Unknown",
    start, end,
    extendedProps: { meal, RecipeID: recipeID, SectionID: sectionID }
  });

  draftChanges.push({ type: "add", RecipeID: recipeID, SectionID: sectionID, Category: meal });
  buildLeftPanel(start.toISOString().split("T")[0], meal);
});

// ===============================
// SAVE CHANGES
// ===============================

async function saveMenuChanges() {
  if (draftChanges.length === 0) return alert("No changes to save.");
  const errors = [];

  for (const change of draftChanges) {
    const isBreakfast = change.Category === "breakfast";

    try {
      if (change.type === "remove") {
        const table = isBreakfast ? "SAVED_SECTIONS" : "MENU_ITEMS";
        const { error } = await supabaseClient.from(table).delete()
          .eq(isBreakfast ? "DietSectionID" : "SectionID", change.SectionID)
          .eq("RecipeID", change.RecipeID);
        if (error) errors.push(error);
      }

      if (change.type === "add") {
        const table = isBreakfast ? "SAVED_SECTIONS" : "MENU_ITEMS";
        const payload = isBreakfast ? 
          { DietSectionID: change.SectionID, RecipeID: change.RecipeID } :
          { SectionID: change.SectionID, RecipeID: change.RecipeID };
        const { error } = await supabaseClient.from(table).insert(payload);
        if (error) errors.push(error);
      }

    } catch (err) { errors.push(err); }
  }

  if (errors.length === 0) {
    draftChanges = [];
    await populateCalendar();
    alert("Menu saved!");
  } else {
    console.error(errors);
    alert("Some changes failed. Check console.");
  }
}