// ===============================
// GLOBALS
// ===============================
let calendar;
let selectedEvent = null;
let draftChanges = []; // pending changes before save
let isPopulating = false; // Flag to prevent multiple simultaneous population calls
let populateTimeout = null; // Timeout for debouncing

// ===============================
// MEAL SLOT → CALENDAR HOUR
// ===============================
function getMealBaseHour(meal) {
    return {
        breakfast: 0,
        lunch: 1,
        dinner: 2
    }[meal] ?? 0;
}

// Helper: format meal for DB enum
function formatMealEnum(meal) {
    return meal.charAt(0).toUpperCase() + meal.slice(1).toLowerCase();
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
        dateClick: onDateClick,
        datesSet: function() {
            // Debounce the populateCalendar call to prevent multiple triggers
            if (populateTimeout) {
                clearTimeout(populateTimeout);
            }
            populateTimeout = setTimeout(() => {
                populateCalendar();
            }, 100);
        }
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
        extendedProps: {
            meal: meal,
            SectionID: null
        }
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
// GET YEARS TO DISPLAY BASED ON CURRENT VIEW
// ===============================
function getYearsToDisplay() {
    const currentDate = calendar.getDate();
    const currentYear = currentDate.getFullYear();
    const currentMonth = currentDate.getMonth();
    
    // Always show the current year
    const years = [currentYear];
    
    // If we're in the last quarter of the year (Oct-Dec), also show next year
    if (currentMonth >= 9) { // October is month 9 (0-indexed)
        years.push(currentYear + 1);
    }
    
    // If we're in the first quarter of the year (Jan-Mar), also show previous year
    if (currentMonth <= 2) {
        years.push(currentYear - 1);
    }
    
    // Remove duplicates and sort
    return [...new Set(years)].sort();
}

// ===============================
// POPULATE CALENDAR
// ===============================
async function populateCalendar() {
    // Prevent multiple simultaneous population calls
    if (isPopulating) {
        console.log("Already populating, skipping...");
        return;
    }
    
    try {
        isPopulating = true;
        
        // Remove all existing events
        calendar.getEvents().forEach(e => e.remove());
        
        const sections = await loadMenuSections();
        
        // Get years to display based on current view
        const yearsToShow = getYearsToDisplay();
        console.log("Showing years:", yearsToShow); // For debugging
        
        // Use a Set to track unique event IDs and prevent duplicates
        const addedEventIds = new Set();
        
        sections.forEach(section => {
            // Make sure MealTime matches the enum casing
            const meal = section.MealTime.toLowerCase();
            const baseHour = getMealBaseHour(meal);
            
            if (section.MENU_ITEMS && section.MENU_ITEMS.length > 0) {
                section.MENU_ITEMS.forEach((item, index) => {
                    yearsToShow.forEach(year => {
                        // Create a unique event ID
                        const eventId = `${section.SectionID}-${item.RecipeID}-${year}`;
                        
                        // Skip if we've already added this event
                        if (addedEventIds.has(eventId)) {
                            return;
                        }
                        
                        // Create a date object for this year
                        const start = new Date(
                            year,
                            section.Month - 1,
                            section.Day,
                            baseHour,
                            index * 10
                        );
                        
                        // Only add if the date is valid (handles Feb 29, etc.)
                        if (start.getMonth() === section.Month - 1 && start.getDate() === section.Day) {
                            const end = new Date(start.getTime() + 10 * 60 * 1000);
                            
                            calendar.addEvent({
                                id: eventId,
                                title: item.RECIPES?.Name || "Unknown",
                                start,
                                end,
                                extendedProps: {
                                    meal,
                                    RecipeID: item.RecipeID,
                                    SectionID: section.SectionID
                                }
                            });
                            
                            // Add to Set to prevent duplicates
                            addedEventIds.add(eventId);
                        }
                    });
                });
            }
        });
    } finally {
        isPopulating = false;
    }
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
    
    // Use a Map to deduplicate events by RecipeID for the left panel
    const uniqueEvents = new Map();
    events.forEach(event => {
        const recipeId = event.extendedProps.RecipeID;
        if (!uniqueEvents.has(recipeId)) {
            uniqueEvents.set(recipeId, event);
        }
    });
    
    uniqueEvents.forEach(event => {
        const label = document.createElement("label");
        label.className = "food-option";
        label.setAttribute("data-recipeid", event.extendedProps.RecipeID);
        
        const span = document.createElement("span");
        span.textContent = event.title;
        
        const remove = document.createElement("button");
        remove.textContent = "×";
        remove.onclick = () => {
            // Remove all instances of this recipe from the calendar
            const eventsToRemove = calendar.getEvents().filter(e => 
                e.startStr.startsWith(dateStr) && 
                e.extendedProps.meal === meal && 
                e.extendedProps.RecipeID === event.extendedProps.RecipeID
            );
            
            eventsToRemove.forEach(e => {
                draftChanges.push({
                    type: "remove",
                    RecipeID: e.extendedProps.RecipeID,
                    SectionID: e.extendedProps.SectionID
                });
                e.remove();
            });
            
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
    window.onclick = e => {
        if (e.target === modal) closeModal();
    };
}

function openModal() {
    document.getElementById("foodchangeMenuWindow").style.display = "block";
    populateFoodDropdown();
}

function closeModal() {
    document.getElementById("foodchangeMenuWindow").style.display = "none";
    selectedEvent = null;
    draftChanges = []; // Clear draft changes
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
    select.innerHTML = '<option value="">Select a recipe...</option>';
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
    const meal = selectedEvent.extendedProps.meal;
    const enumMeal = formatMealEnum(meal);
    
    let sectionID = selectedEvent.extendedProps.SectionID;
    const month = date.getMonth() + 1;
    const day = date.getDate();
    
    // ------------------------------
    // CHECK OR CREATE MENU SECTION
    // ------------------------------
    try {
        const { data: existingSection, error: checkError } = await supabaseClient
            .from("MENU_SECTION")
            .select("SectionID")
            .eq("Month", month)
            .eq("Day", day)
            .eq("MealTime", enumMeal)
            .maybeSingle();
        
        if (checkError) {
            throw checkError;
        }
        
        if (existingSection) {
            sectionID = existingSection.SectionID;
        } else {
            const { data: newSection, error: insertError } = await supabaseClient
                .from("MENU_SECTION")
                .insert({
                    Month: month,
                    Day: day,
                    MealTime: enumMeal
                })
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
    // ADD EVENT TO CALENDAR - Using the actual year from the selected event
    // ------------------------------
    const start = new Date(
        date.getFullYear(), // Use the actual year from the selected event
        month - 1,
        day,
        getMealBaseHour(meal),
        Math.floor(Math.random() * 50)
    );
    const end = new Date(start.getTime() + 10 * 60 * 1000);
    
    const recipe = window.allRecipes.find(r => r.RecipeID == recipeID);
    
    // Create a unique ID for the new event
    const eventId = `${sectionID}-${recipeID}-${date.getFullYear()}`;
    
    calendar.addEvent({
        id: eventId,
        title: recipe?.Name || "Unknown",
        start,
        end,
        extendedProps: {
            meal,
            RecipeID: recipeID,
            SectionID: sectionID
        }
    });
    
    // ------------------------------
    // ADD TO DRAFT CHANGES
    // ------------------------------
    draftChanges.push({
        type: "add",
        RecipeID: recipeID,
        SectionID: sectionID
    });
    
    buildLeftPanel(start.toISOString().split("T")[0], meal);
});

async function saveMenuChanges() {
    if (!selectedEvent) return alert("No event selected");
    
    const date = new Date(selectedEvent.start);
    const month = date.getMonth() + 1;
    const day = date.getDate();
    
    // Use capitalized meal name to match DB enum
    const meal = formatMealEnum(selectedEvent.extendedProps.meal);
    
    // -----------------------
    // 1. Find or create section
    // -----------------------
    let { data: section, error } = await supabaseClient
        .from("MENU_SECTION")
        .select("*")
        .eq("Month", month)
        .eq("Day", day)
        .eq("MealTime", meal)
        .maybeSingle();
    
    // -----------------------
    // 2. Create if missing
    // -----------------------
    if (!section) {
        const { data: newSection, error: insertError } = await supabaseClient
            .from("MENU_SECTION")
            .insert({
                Month: month,
                Day: day,
                MealTime: meal
            })
            .select()
            .single();
        
        if (insertError) {
            console.error(insertError);
            return alert("Failed to create menu section");
        }
        section = newSection;
    }
    
    const sectionID = section.SectionID;
    
    // -----------------------
    // 3. Get current items from the left panel
    // -----------------------
    const items = [];
    const foodOptions = document.querySelectorAll("#mealItemList .food-option");
    
    foodOptions.forEach(option => {
        const recipeID = option.getAttribute("data-recipeid");
        if (recipeID) {
            items.push({
                SectionID: sectionID,
                RecipeID: parseInt(recipeID)
            });
        }
    });
    
    // -----------------------
    // 4. Clear old items and insert new ones
    // -----------------------
    try {
        // Delete existing items for this section
        const { error: deleteError } = await supabaseClient
            .from("MENU_ITEMS")
            .delete()
            .eq("SectionID", sectionID);
        
        if (deleteError) throw deleteError;
        
        // Insert new items if there are any
        if (items.length > 0) {
            const { error: insertError } = await supabaseClient
                .from("MENU_ITEMS")
                .insert(items);
            
            if (insertError) throw insertError;
        }
        
        // -----------------------
        // 5. Clear draft changes
        // -----------------------
        draftChanges = [];
        
        // -----------------------
        // 6. Refresh calendar
        // -----------------------
        await populateCalendar();
        
        // Close modal
        document.getElementById("foodchangeMenuWindow").style.display = "none";
        alert("Menu saved successfully!");
        
    } catch (error) {
        console.error("Error saving menu:", error);
        alert("Failed to save menu: " + error.message);
    }
}