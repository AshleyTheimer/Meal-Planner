// ===============================
// GLOBALS
// ===============================

let calendar;
let selectedEvent = null;


// ===============================
// MEAL SLOT → CALENDAR HOUR
// ===============================

function getMealBaseHour(meal){

return {
breakfast:0,
lunch:1,
dinner:2
}[meal] ?? 0;

}


// ===============================
// PAGE LOAD
// ===============================

document.addEventListener("DOMContentLoaded",async()=>{

initSupabase();

await loadRecipes();

initCalendar();

await populateCalendar();

initModalControls();

document
.getElementById("printCalendar")
.addEventListener("click",()=>window.print());

});


// ===============================
// SUPABASE INIT
// ===============================

function initSupabase(){

if(window.supabaseClient) return;

window.supabaseClient=
supabase.createClient(
"https://gbbeuosxmibuhffqfpfv.supabase.co",
"sb_publishable_8Zi3Wlxr_HmIVB5t_DolMQ_aqrNP1B1"
);

}


// ===============================
// CALENDAR SETUP
// ===============================

function initCalendar(){

calendar=new FullCalendar.Calendar(

document.getElementById("calendar"),

{

initialView:"timeGridWeek",

allDaySlot:false,

height:"90vh",

expandRows:true,

displayEventTime:false,

firstDay:1,

slotMinTime:"00:00:00",

slotMaxTime:"03:00:00",

slotDuration:"01:00:00",

headerToolbar:{
left:"prev,next today",
center:"title",
right:"timeGridWeek,dayGridMonth"
},

slotLabelContent:(arg)=>{

const h=arg.date.getHours();

if(h===0) return {html:"Breakfast"};
if(h===1) return {html:"Lunch"};
if(h===2) return {html:"Dinner"};

},

eventClick:onEventClick

});

calendar.render();

}


// ===============================
// EVENT CLICK
// ===============================

function onEventClick(info){

selectedEvent=info.event;

const date=selectedEvent.start;

const dayName=date.toLocaleDateString(
"en-US",
{weekday:"long"}
);

const meal=selectedEvent.extendedProps.meal;

document.getElementById("editorTitle")
.textContent=`${dayName} - ${meal}`;

buildLeftPanel(
selectedEvent.startStr.split("T")[0],
meal
);

openModal();

}


// ===============================
// LOAD MENU DATA
// ===============================

async function loadMenuSections(){

const {data,error}=await supabaseClient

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

if(error){

console.error(error);

return[];

}

return data;

}


// ===============================
// POPULATE CALENDAR
// ===============================

async function populateCalendar(){

calendar.getEvents().forEach(e=>e.remove());

const sections=await loadMenuSections();

const year=new Date().getFullYear();

sections.forEach(section=>{

const meal=section.MealTime.toLowerCase();

const baseHour=getMealBaseHour(meal);

const dateStr=
`${year}-${String(section.Month).padStart(2,"0")}-${String(section.Day).padStart(2,"0")}`;

section.MENU_ITEMS?.forEach((item,index)=>{

const start=new Date(`${dateStr}T00:00:00`);

start.setHours(baseHour);

start.setMinutes(index*10);

const end=new Date(start);

end.setMinutes(start.getMinutes()+10);

calendar.addEvent({

id:`${section.SectionID}-${item.RecipeID}`,

title:item.RECIPES?.Name || "Unknown",

start:start,

end:end,

extendedProps:{
meal:meal,
RecipeID:item.RecipeID,
SectionID:section.SectionID
}

});

});

});

}


// ===============================
// LEFT PANEL BUILD
// ===============================

function buildLeftPanel(dateStr,meal){

const list=document.getElementById("mealItemList");

list.innerHTML="";

const events=calendar

.getEvents()

.filter(e=>
e.startStr.startsWith(dateStr) &&
e.extendedProps.meal===meal
);

events.forEach(event=>{

const label=document.createElement("label");

label.className="food-option";

const radio=document.createElement("input");

radio.type="radio";

radio.name="mealItem";

radio.value=event.title;

const span=document.createElement("span");

span.textContent=event.title;

const remove=document.createElement("button");

remove.textContent="×";

remove.className="remove-item";

remove.onclick=()=>{

event.remove();

buildLeftPanel(dateStr,meal);

};

label.append(radio,span,remove);

list.appendChild(label);

});

}


// ===============================
// MODAL CONTROLS
// ===============================

function initModalControls(){

const modal=document.getElementById("foodchangeMenuWindow");

modal.querySelector(".close")
.onclick=closeModal;

window.onclick=(e)=>{

if(e.target===modal) closeModal();

};

}


function openModal(){

document
.getElementById("foodchangeMenuWindow")
.style.display="block";

populateFoodDropdown();

}


function closeModal(){

document
.getElementById("foodchangeMenuWindow")
.style.display="none";

selectedEvent=null;

}


// ===============================
// LOAD RECIPES
// ===============================

window.allRecipes=[];

async function loadRecipes(){

const {data,error}=await supabaseClient

.from("RECIPES")

.select("RecipeID,Name")

.order("Name");

if(error){

console.error(error);

return;

}

window.allRecipes=data;

}


// ===============================
// FOOD DROPDOWN
// ===============================

function populateFoodDropdown(){

const select=document.getElementById("foodSelect");

select.innerHTML=
'<option value="">Select a Search Result...</option>';

window.allRecipes.forEach(recipe=>{

const option=document.createElement("option");

option.value=recipe.RecipeID;

option.textContent=recipe.Name;

select.appendChild(option);

});

}