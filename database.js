document.addEventListener('DOMContentLoaded', function () {

  // Initialize Supabase client once
if (!window.supabaseClient) {
    window.supabaseClient = window.supabase.createClient(
        'https://gbbeuosxmibuhffqfpfv.supabase.co',
        'sb_publishable_8Zi3Wlxr_HmIVB5t_DolMQ_aqrNP1B1'
    );
};

// Store all recipes globally
window.allRecipes = [];

// Load recipes from database
window.loadRecipes = async function () {
    const { data, error } = await window.supabaseClient
        .from("RECIPES")
        .select("RecipeID, Name")
        .order("Name");

    if (error) {
        console.error("Error loading recipes:", error);
        return;
    }

    window.allRecipes = data;
};

// Load events from database
window.loadEvents = async function () {
    const { data, error } = await window.supabaseClient
        .from("EVENT_ITEMS")
        .select("EVENTID, RecipeID, start, meal")
        .order("start");

    if (error) {
        console.error("Error loading food items:", error);
        return;
    }

    return data;
};
});
