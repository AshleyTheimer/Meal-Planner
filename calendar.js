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
// PAGE LOAD
// ===============================

document.addEventListener("DOMContentLoaded", async () => {
  console.log("DOM Content Loaded");
  
  initSupabase();
  initCalendar();
  initModalControls();
  await populateCalendar();

  const saveBtn = document.getElementById("saveMenu");
  if (saveBtn) {
    saveBtn.addEventListener("click", saveMenuChanges);
  }

  const addBtn = document.getElementById("addItem");
  if (addBtn) {
    addBtn.addEventListener("click", addPlaceholderItem);
  }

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
  
  // Dropdown change event for swapping items
  const foodSelect = document.getElementById("foodSelect");
  if (foodSelect) {
    foodSelect.addEventListener("change", function() {
      const selectedRadio = document.querySelector('input[name="mealItem"]:checked');
      
      if (!selectedRadio) {
        alert("Please select a food item on the left first.");
        return;
      }
      
      // Find the parent label to get the event ID
      const parentLabel = selectedRadio.closest('.food-option');
      const eventId = parentLabel ? parentLabel.getAttribute("data-eventid") : null;
      
      if (!eventId) {
        alert("Could not find the selected event");
        return;
      }
      
      // Get the calendar event
      const calendarEvent = calendar.getEventById(eventId);
      if (!calendarEvent) {
        alert("Could not find the calendar event");
        return;
      }
      
      const newValue = this.options[this.selectedIndex].text;
      const recipeID = this.value;
      const isPlaceholder = calendarEvent.extendedProps.isPlaceholder || false;
      
      // Update the calendar event
      calendarEvent.setProp("title", newValue);
      calendarEvent.setExtendedProp("RecipeID", parseInt(recipeID));
      calendarEvent.setExtendedProp("isPlaceholder", false);
      
      // Update the background color (remove placeholder styling)
      /* calendarEvent.setProp("backgroundColor", null);
      calendarEvent.setProp("borderColor", null);
      calendarEvent.setProp("textColor", null); */
	  
	  calendarEvent.setProp("backgroundColor", "#ffffff");
	  calendarEvent.setProp("borderColor", "#ccc");
	  calendarEvent.setProp("textColor", "#000");
	  
	  /*const selectedRecipe = allRecipes.find(r => r.RecipeID == recipeID);
	  const category = (selectedRecipe?.Category || "").toLowerCase();
	  const color = categoryColors[category] || null;

	  calendarEvent.setProp("backgroundColor", color);
	  calendarEvent.setProp("borderColor", color);
	  calendarEvent.setProp("textColor", "#000");
	  calendarEvent.setExtendedProp("category", category); */
      
      // Update the radio button
      selectedRadio.value = recipeID;
      selectedRadio.removeAttribute("data-placeholder");
      
      // Update the visible text
      const textSpan = selectedRadio.nextElementSibling;
      if (textSpan && textSpan.classList.contains('item-title')) {
        textSpan.textContent = newValue;
        textSpan.style.color = "";
        textSpan.style.fontStyle = "";
      }
      
      // Remove placeholder class from parent label
      parentLabel.classList.remove("placeholder");
      
      // Add to draft changes for saving
      draftChanges.push({
        type: isPlaceholder ? "add" : "update",
        RecipeID: parseInt(recipeID),
        SectionID: calendarEvent.extendedProps.SectionID,
        Category: calendarEvent.extendedProps.meal,
        oldTitle: calendarEvent.title
      });
      
      console.log("Item swapped successfully:", newValue);
    });
  }
  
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
    const select = document.getElementById("foodSelect");
    select.innerHTML = '<option value="">Select a recipe...</option>';

    const category = document.getElementById("categoryFilter").value.toLowerCase();

    const filtered = allRecipes.filter(r => {
        const matchesSearch = r.Name.toLowerCase().includes(searchText.toLowerCase());
        const matchesCategory =
            category === "all" || (r.Category || "").toLowerCase() === category;

        return matchesSearch && matchesCategory;
    });

    filtered.forEach(r => {
        const opt = document.createElement("option");
        opt.value = r.RecipeID;
        opt.textContent = r.Name;
        select.appendChild(opt);
    });

    if (filtered.length === 0) {
        const opt = document.createElement("option");
        opt.textContent = "No results found";
        opt.disabled = true;
        select.appendChild(opt);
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
    },
	
	slotLaneClassNames: function(arg) {
		const hour = arg.date.getHours();

		if (hour === 0) return ["breakfast-slot"];
		if (hour === 1) return ["lunch-slot"];
		if (hour === 2) return ["dinner-slot"];
	},
  });
  calendar.render();
}

// ===============================
// MODAL CONTROLS
// ===============================

function openModal() { 
  document.getElementById("foodchangeMenuWindow").style.display = "block"; 
  populateFoodDropdown(); 
}

function closeModal() { 
  document.getElementById("foodchangeMenuWindow").style.display = "none"; 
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
  console.log("meal:", meal);
  
  const categoryFilter = document.getElementById("categoryFilter");
  if (categoryFilter) {
    categoryFilter.value = meal;
    categoryFilter.dispatchEvent(new Event('change'));
  }
  
  document.getElementById("editorTitle").textContent = `${dayName} - ${meal}`;
  
  // Build left panel with radio buttons
  buildLeftPanelWithRadios(date, meal, info.event.id);
  
  if (document.getElementById("foodchangeMenuWindow").style.display !== "block") {
    openModal();
  }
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
  if (categoryFilter) {
    categoryFilter.value = meal;
    categoryFilter.dispatchEvent(new Event('change'));
  }
  
  // Build left panel with radio buttons (empty for new slot)
  buildLeftPanelWithRadios(clickedDate, meal, null);
  openModal();
}

// ===============================
// BUILD LEFT PANEL WITH RADIOS
// ===============================

function buildLeftPanelWithRadios(date, meal, selectedEventId) {
  const list = document.getElementById("mealItemList");
  list.innerHTML = "";
  
  const dateStr = date.toISOString().split("T")[0];
  
  const events = calendar.getEvents()
    .filter(e => e.startStr.startsWith(dateStr) && e.extendedProps.meal === meal);

  events.forEach(event => {
    const isPlaceholder = event.extendedProps.isPlaceholder || false;
    
    const label = document.createElement("label");
    label.className = "food-option";
    label.setAttribute("data-eventid", event.id); // Store event ID on the label
    
    if (isPlaceholder) {
      label.classList.add("placeholder");
    }
    
    const input = document.createElement("input");
    input.type = "radio";
    input.name = "mealItem";
    input.value = event.extendedProps.RecipeID || "";
    
    // Pre-select if this is the clicked event
    if (event.id === selectedEventId) {
      input.checked = true;
    }
    
    const span = document.createElement("span");
    span.textContent = event.title;
    span.className = "item-title";
    if (isPlaceholder) {
      span.style.color = "#999";
      span.style.fontStyle = "italic";
    }
    
    const removeBtn = document.createElement("button");
    removeBtn.textContent = "×";
    removeBtn.className = "remove-btn";
    removeBtn.type = "button";
    
    removeBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      
      if (!isPlaceholder) {
        draftChanges.push({
          type: "remove",
          RecipeID: event.extendedProps.RecipeID,
          SectionID: event.extendedProps.SectionID,
          Category: meal
        });
      }
      
      event.remove();
      buildLeftPanelWithRadios(date, meal, selectedEventId);
    });
    
    label.appendChild(input);
    label.appendChild(span);
    label.appendChild(removeBtn);
    list.appendChild(label);
  });
  
  // If no events, show empty message
  if (events.length === 0) {
    const emptyMsg = document.createElement("div");
    emptyMsg.className = "empty-message";
    emptyMsg.textContent = "Click 'Add Item' to create a placeholder";
    list.appendChild(emptyMsg);
  }
}

// ===============================
// ADD PLACEHOLDER ITEM
// ===============================

async function addPlaceholderItem() {
  console.log("Adding placeholder item");
  
  if (!selectedEvent) {
    alert("Please select a meal slot first");
    return;
  }
  
  const date = new Date(selectedEvent.start);
  const meal = selectedEvent.extendedProps.meal;
  const dateStr = date.toISOString().split("T")[0];
  
  // Create a unique ID for the placeholder
  const placeholderId = `placeholder-${dateStr}-${meal}-${Date.now()}`;
  
  // Calculate position for the new item
  const existingCount = calendar.getEvents().filter(e => 
    e.startStr.startsWith(dateStr) && 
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
  
  // Add placeholder event to calendar
  calendar.addEvent({
    id: placeholderId,
    title: "➕ New Item (click to edit)",
    start: start,
    end: end,
    backgroundColor: "#f0f0f0",
    borderColor: "#ccc",
    textColor: "#666",
    extendedProps: { 
      meal: meal, 
      isPlaceholder: true,
      SectionID: selectedEvent.extendedProps.SectionID 
    }
  });
  
  // Rebuild left panel with the new placeholder selected
  buildLeftPanelWithRadios(date, meal, placeholderId);
  
  // Show a helpful message
  alert("Placeholder added! Select it, then choose a recipe from the dropdown to replace it.");
  
  // Notify that changes have been made (even if not saved yet)
  // This helps if the user doesn't save immediately
  notifyMealPlanChanged();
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
		
		//const recipeCategory = (item.RECIPES?.Category || "").toLowerCase();
		//const color = categoryColors[recipeCategory] || null;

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

        /* calendar.addEvent({
          id: `${section.SectionID}-${item.RecipeID}`,
          title: item.RECIPES?.Name || "Unknown",
          start, end,
          extendedProps: { 
            meal, 
            RecipeID: item.RecipeID, 
            SectionID: section.SectionID,
            isPlaceholder: false
          }
        }); */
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

function getDateOfWeek(dayID) {
  const now = new Date();
  const monday = new Date(now);
  const diff = now.getDay() === 0 ? -6 : 1 - now.getDay();
  monday.setDate(now.getDate() + diff);
  const target = new Date(monday);
  target.setDate(monday.getDate() + dayID);
  return target;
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
    .eq("Category","Breakfast");

  if (error) { 
    console.error("Error loading breakfast:", error); 
    return []; 
  }

  return data.map(plan => {
    const date = getDateOfWeek(plan.DayID);
    return {
      SectionID: `breakfast-${plan.DietSectionID}`,
      Day: date.getDate(),
      Month: date.getMonth() + 1,
      MealTime: "Breakfast",
      MENU_ITEMS: plan.SAVED_SECTIONS.map(item => ({
        RecipeID: item.RecipeID,
        RECIPES: { Name: item.RECIPES?.Name || "Unknown" }
      }))
    };
  });
}

// ===============================
// SAVE CHANGES
// ===============================

async function saveMenuChanges() {
  // Filter out placeholders from draft changes
  const realChanges = draftChanges.filter(change => 
    change.type !== "placeholder" && change.RecipeID
  );
  
  if (realChanges.length === 0) {
    // Check if there are any placeholders in the calendar
    const hasPlaceholders = calendar.getEvents().some(e => e.extendedProps.isPlaceholder);
    
    if (hasPlaceholders) {
      alert("Please replace all placeholders with real recipes before saving.");
      return;
    }
    
    alert("No real changes to save.");
    return;
  }
  
  const errors = [];
  
  // Deduplicate changes
  const uniqueAdds = new Map();
  
  realChanges.forEach(change => {
    if (change.type === "add" || change.type === "update") {
      const key = `${change.SectionID}-${change.RecipeID}`;
      uniqueAdds.set(key, change);
    }
  });
  
  const uniqueDraftChanges = Array.from(uniqueAdds.values());

  for (const change of uniqueDraftChanges) {
    try {
      const isBreakfast = change.Category === "breakfast";
      // Ensure SectionID exists
      if (!change.SectionID) {
        const date = new Date(selectedEvent.start);
        change.SectionID = await ensureSection(date, change.Category);
      }
      
      if (change.type === "add" || change.type === "update") {
        const table = isBreakfast ? "SAVED_SECTIONS" : "MENU_ITEMS";
        const idField = isBreakfast ? "DietSectionID" : "SectionID";
        
        // Check if already exists
        const { data: existing } = await supabaseClient
          .from(table)
          .select(`${idField}, RecipeID`)
          .eq(idField, change.SectionID)
          .eq("RecipeID", change.RecipeID)
          .maybeSingle();
          
        if (!existing) {
          const payload = isBreakfast ? 
            { DietSectionID: change.SectionID, RecipeID: change.RecipeID } :
            { SectionID: change.SectionID, RecipeID: change.RecipeID };
            
          const { error } = await supabaseClient
            .from(table)
            .insert(payload);
            
          if (error) errors.push(error);
        }
      }

    } catch (err) { 
      errors.push(err); 
    }
  }

  if (errors.length === 0) {
    draftChanges = [];
    await populateCalendar();
    alert("Menu saved successfully!");
    closeModal();
    
    // 🔔 NOTIFY OTHER PAGES ABOUT THE CHANGE
    notifyMealPlanChanged();
  } else {
    console.error("Errors saving:", errors);
    alert("Some changes failed. Check console for details.");
  }
}