document.addEventListener('DOMContentLoaded', function () {

  // Initialize Supabase client once
  if (!window.supabaseClient) {
    window.supabaseClient = window.supabase.createClient(
      'https://gbbeuosxmibuhffqfpfv.supabase.co',
      'sb_publishable_8Zi3Wlxr_HmIVB5t_DolMQ_aqrNP1B1'
    );
  }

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

  // ===============================
  // SHOPPING LIST FUNCTIONALITY
  // ===============================

  /**
   * Get all ingredients needed for meals from current week through Tuesday
   * Orders on Monday, needs list for Wednesday grocery run
   * @param {Date} currentDate - Reference date (defaults to today)
   * @returns {Promise<Object>} - Organized ingredient list with totals
   */
  window.getCurrentWeekIngredients = async function (currentDate = new Date()) {
    try {
      // Calculate the date range (current week through Tuesday)
      const dateRange = calculateDateRange(currentDate);
      console.log(`Fetching ingredients for ${dateRange.start.toLocaleDateString()} to ${dateRange.end.toLocaleDateString()}`);

      // Get all meals in this date range
      const meals = await fetchMealsInDateRange(dateRange);

      if (meals.length === 0) {
        console.log('No meals found for this period');
        return {
          ingredients: [],
          summary: {
            totalMeals: 0,
            dateRange: dateRange,
            generatedDate: new Date().toISOString()
          }
        };
      }

      // Get recipes and their ingredients
      const recipeIds = [...new Set(meals.map(m => m.RecipeID))];
      const recipesWithIngredients = await fetchRecipesWithIngredients(recipeIds);

      // Calculate ingredient totals
      const ingredientTotals = calculateIngredientTotals(meals, recipesWithIngredients);

      // Get current inventory to show what's needed vs what's in stock
      const currentInventory = await fetchCurrentInventory();

      // Calculate needed quantities (accounting for inventory)
      const neededIngredients = calculateNeededQuantities(ingredientTotals, currentInventory);

      // Sort and organize by category
      const organizedIngredients = await organizeByCategory(neededIngredients);

      return {
        ingredients: organizedIngredients,
        summary: {
          totalMeals: meals.length,
          dateRange: dateRange,
          generatedDate: new Date().toISOString(),
          totalIngredients: neededIngredients.length,
          itemsToPurchase: neededIngredients.filter(i => i.needsPurchase).length
        }
      };

    } catch (error) {
      console.error('Error getting current week ingredients:', error);
      throw error;
    }
  };

 /**
 * Calculate date range for grocery list - planning one week ahead
 * She orders Monday, needs groceries for the following week (Wednesday through next Tuesday)
 * @param {Date} currentDate - Reference date (defaults to today)
 * @returns {Object} - Start and end dates for the grocery list
 */
function calculateDateRange(currentDate) {
  const today = new Date(currentDate);
  today.setHours(0, 0, 0, 0);
  
  // Find the Monday of NEXT week (planning ahead)
  const currentDayOfWeek = today.getDay(); // 0 = Sunday, 1 = Monday, etc.
  
  // Calculate days to next Monday
  let daysToNextMonday;
  if (currentDayOfWeek === 0) { // Sunday
    daysToNextMonday = 1; // Tomorrow is Monday
  } else if (currentDayOfWeek === 1) { // Monday
    daysToNextMonday = 7; // Next Monday (skip current week)
  } else {
    daysToNextMonday = (8 - currentDayOfWeek); // Days until next Monday
  }
  
  const nextMonday = new Date(today);
  nextMonday.setDate(today.getDate() + daysToNextMonday);
  
  // Start from Wednesday (2 days after Monday)
  const startDate = new Date(nextMonday);
  startDate.setDate(nextMonday.getDate() + 2); // Wednesday of next week
  
  // End on Tuesday of the following week (6 days after Monday)
  const endDate = new Date(nextMonday);
  endDate.setDate(nextMonday.getDate() + 8); // Tuesday of week after next
  
  console.log(`Planning ahead: Current date: ${today.toLocaleDateString()}`);
  console.log(`Grocery list for: ${startDate.toLocaleDateString()} to ${endDate.toLocaleDateString()}`);
  
  return { start: startDate, end: endDate };
}

  /**
   * Fetch all meals (breakfast, lunch, dinner) within date range
   */
  async function fetchMealsInDateRange(dateRange) {
    const meals = [];
    const currentDate = new Date(dateRange.start);

    // For each day in range
    while (currentDate <= dateRange.end) {
      const year = currentDate.getFullYear();
      const month = currentDate.getMonth() + 1;
      const day = currentDate.getDate();
      const dayOfWeek = currentDate.getDay(); // 0 = Sunday, 1 = Monday, etc.
      const dayID = dayOfWeek === 0 ? 6 : dayOfWeek - 1; // Convert to Monday=0, Sunday=6

      // Get breakfast for this day (from SAVED_MEAL_PLANS)
      const breakfastMeals = await fetchBreakfastForDay(dayID);

      // Get lunch and dinner for this day (from MENU_SECTION)
      const lunchDinnerMeals = await fetchLunchDinnerForDay(month, day);

      // Add meals with their date context
      breakfastMeals.forEach(meal => {
        meals.push({
          ...meal,
          date: new Date(currentDate),
          mealType: 'breakfast',
          dayOfWeek: dayID
        });
      });

      lunchDinnerMeals.forEach(meal => {
        meals.push({
          ...meal,
          date: new Date(currentDate),
          mealType: meal.MealTime.toLowerCase(),
          dayOfWeek: dayID
        });
      });

      // Move to next day
      currentDate.setDate(currentDate.getDate() + 1);
    }

    return meals;
  }

  /**
   * Fetch breakfast for a specific day
   */
  async function fetchBreakfastForDay(dayID) {
    try {
      const { data, error } = await window.supabaseClient
        .from('SAVED_MEAL_PLANS')
        .select(`
          DietSectionID,
          DietID,
          DayID,
          Category,
          DIET_TYPES (
            DietID,
            Name,
            CurrentServings
          ),
          SAVED_SECTIONS (
            RecipeID,
            RECIPES (
              RecipeID,
              Name,
              BaseServings,
              Category
            )
          )
        `)
        .eq('DayID', dayID)
        .eq('Category', 'Breakfast');

      if (error) {
        console.error('Error fetching breakfast:', error);
        return [];
      }

      // Flatten the nested structure
      const meals = [];
      data.forEach(plan => {
        plan.SAVED_SECTIONS?.forEach(section => {
          if (section.RECIPES) {
            meals.push({
              RecipeID: section.RecipeID,
              RecipeName: section.RECIPES.Name,
              BaseServings: section.RECIPES.BaseServings,
              CurrentServings: plan.DIET_TYPES?.CurrentServings || 1,
              DietID: plan.DietID,
              DietName: plan.DIET_TYPES?.Name,
              MealTime: 'Breakfast',
              SectionID: plan.DietSectionID
            });
          }
        });
      });

      return meals;

    } catch (error) {
      console.error('Error in fetchBreakfastForDay:', error);
      return [];
    }
  }

  /**
   * Fetch lunch and dinner for a specific day
   */
  async function fetchLunchDinnerForDay(month, day) {
    try {
      const { data, error } = await window.supabaseClient
        .from('MENU_SECTION')
        .select(`
          SectionID,
          Month,
          Day,
          MealTime,
          MENU_ITEMS (
            RecipeID,
            RECIPES (
              RecipeID,
              Name,
              BaseServings,
              Category
            )
          )
        `)
        .eq('Month', month)
        .eq('Day', day)
        .in('MealTime', ['Lunch', 'Dinner']);

      if (error) {
        console.error('Error fetching lunch/dinner:', error);
        return [];
      }

      // Flatten the nested structure
      const meals = [];
      data.forEach(section => {
        section.MENU_ITEMS?.forEach(item => {
          if (item.RECIPES) {
            meals.push({
              RecipeID: item.RecipeID,
              RecipeName: item.RECIPES.Name,
              BaseServings: item.RECIPES.BaseServings,
              CurrentServings: 1, // Default for lunch/dinner
              MealTime: section.MealTime,
              SectionID: section.SectionID
            });
          }
        });
      });

      return meals;

    } catch (error) {
      console.error('Error in fetchLunchDinnerForDay:', error);
      return [];
    }
  }

  /**
   * Fetch recipes with their ingredients
   */
  async function fetchRecipesWithIngredients(recipeIds) {
    if (recipeIds.length === 0) return {};

    try {
      const { data, error } = await window.supabaseClient
        .from('RECIPE_INGREDIENTS')
        .select(`
          RecipeID,
          IngredientID,
          BaseQtyNeed,
          Unit,
          PrepAdvance,
          IngredientOrder,
          INGREDIENTS (
            IngredientID,
            Name,
            BaseUnit,
            NutritionBaseServing,
            Calories,
            Protein
          )
        `)
        .in('RecipeID', recipeIds);

      if (error) {
        console.error('Error fetching recipe ingredients:', error);
        return {};
      }

      // Group by RecipeID
      const recipesMap = {};
      data.forEach(item => {
        if (!recipesMap[item.RecipeID]) {
          recipesMap[item.RecipeID] = [];
        }
        recipesMap[item.RecipeID].push(item);
      });

      return recipesMap;

    } catch (error) {
      console.error('Error in fetchRecipesWithIngredients:', error);
      return {};
    }
  }

  /**
   * Calculate total quantities needed for each ingredient
   */
  function calculateIngredientTotals(meals, recipesWithIngredients) {
    const ingredientMap = new Map();

    meals.forEach(meal => {
      const recipeIngredients = recipesWithIngredients[meal.RecipeID] || [];

      // Scale factor based on servings
      const scaleFactor = (meal.CurrentServings || 1) / (meal.BaseServings || 1);

      recipeIngredients.forEach(ri => {
        const scaledQty = ri.BaseQtyNeed * scaleFactor;
        const key = `${ri.IngredientID}`;

        if (ingredientMap.has(key)) {
          const existing = ingredientMap.get(key);
          existing.totalQuantity += scaledQty;
          existing.recipes.push({
            recipeId: meal.RecipeID,
            recipeName: meal.RecipeName,
            quantity: scaledQty,
            mealType: meal.mealType,
            date: meal.date
          });
        } else {
          ingredientMap.set(key, {
            ingredientId: ri.IngredientID,
            ingredientName: ri.INGREDIENTS?.Name || 'Unknown',
            baseUnit: ri.INGREDIENTS?.BaseUnit || ri.Unit,
            totalQuantity: scaledQty,
            unit: ri.Unit,
            nutritionPerUnit: ri.INGREDIENTS?.Calories || 0,
            proteinPerUnit: ri.INGREDIENTS?.Protein || 0,
            recipes: [{
              recipeId: meal.RecipeID,
              recipeName: meal.RecipeName,
              quantity: scaledQty,
              mealType: meal.mealType,
              date: meal.date
            }]
          });
        }
      });
    });

    return Array.from(ingredientMap.values());
  }

  /**
   * Fetch current inventory levels
   */
  async function fetchCurrentInventory() {
    try {
      const { data, error } = await window.supabaseClient
        .from('INVENTORY_ITEMS')
        .select(`
          ItemID,
          IngredientID,
          NumUnits,
          NumInUnit,
          SurplusPkgs,
          QtyInPkg,
          Unit,
          MinQty,
          LastUpdate,
          INGREDIENTS (
            IngredientID,
            Name,
            BaseUnit
          )
        `);

      if (error) {
        console.error('Error fetching inventory:', error);
        return [];
      }

      return data;

    } catch (error) {
      console.error('Error in fetchCurrentInventory:', error);
      return [];
    }
  }

  /**
   * Calculate needed quantities (total needed minus what's in inventory)
   */
  function calculateNeededQuantities(ingredientTotals, inventory) {
    // Create a map of current inventory by ingredient
    const inventoryMap = new Map();
    inventory.forEach(item => {
      // Calculate total available quantity
      let totalAvailable = item.NumUnits * item.NumInUnit;
      totalAvailable += item.SurplusPkgs * item.QtyInPkg;

      inventoryMap.set(item.IngredientID, {
        available: totalAvailable,
        minQty: item.MinQty,
        unit: item.Unit
      });
    });

    return ingredientTotals.map(ingredient => {
      const inventory = inventoryMap.get(ingredient.ingredientId);
      let neededQuantity = ingredient.totalQuantity;
      let currentStock = 0;

      if (inventory) {
        currentStock = inventory.available;
        neededQuantity = Math.max(0, ingredient.totalQuantity - inventory.available);
      }

      return {
        ...ingredient,
        currentStock,
        neededQuantity,
        needsPurchase: neededQuantity > 0,
        status: neededQuantity === 0 ? 'In Stock' :
          (currentStock > 0 ? 'Partial' : 'Out of Stock')
      };
    });
  }

  /**
   * Organize ingredients by category
   */
  async function organizeByCategory(ingredients) {
    try {
      // Get categories from inventory categories
      const { data: categories, error } = await window.supabaseClient
        .from('INVENTORY_CATEGORIES')
        .select('CatID, Name')
        .order('Name');

      if (error) {
        console.error('Error fetching categories:', error);
        return { uncategorized: ingredients };
      }

      // Create category map
      const organized = {};
      categories.forEach(cat => {
        organized[cat.Name] = [];
      });
      organized['Uncategorized'] = [];

      // Group ingredients (you may want to enhance this by joining with INVENTORY_ITEMS)
      ingredients.forEach(ingredient => {
        // For now, put all in uncategorized
        organized['Uncategorized'].push(ingredient);
      });

      return organized;

    } catch (error) {
      console.error('Error in organizeByCategory:', error);
      return { uncategorized: ingredients };
    }
  }

  /**
   * Format ingredients for display (creates a shopping list)
   */
  window.formatShoppingList = function (ingredientData) {
    const shoppingList = [];

    // Flatten the categorized ingredients
    Object.entries(ingredientData.ingredients).forEach(([category, ingredients]) => {
      if (ingredients.length === 0) return;

      shoppingList.push(`\n=== ${category} ===`);

      ingredients.forEach(ingredient => {
        if (ingredient.needsPurchase) {
          shoppingList.push(
            `${ingredient.ingredientName}: ${ingredient.neededQuantity.toFixed(2)} ${ingredient.unit} ` +
            `(Need ${ingredient.neededQuantity.toFixed(2)}, Have ${ingredient.currentStock.toFixed(2)})`
          );

          // List which recipes this is for
          ingredient.recipes.forEach(recipe => {
            const dateStr = recipe.date.toLocaleDateString();
            shoppingList.push(`  └─ ${recipe.recipeName} (${recipe.mealType}, ${dateStr}): ${recipe.quantity.toFixed(2)} ${ingredient.unit}`);
          });
        }
      });
    });

    // Add summary
    shoppingList.unshift('\n=== SHOPPING LIST ===');
    shoppingList.unshift(`Generated: ${new Date().toLocaleString()}`);
    shoppingList.unshift(`Period: ${ingredientData.summary.dateRange.start.toLocaleDateString()} - ${ingredientData.summary.dateRange.end.toLocaleDateString()}`);
    shoppingList.unshift(`Total Meals: ${ingredientData.summary.totalMeals}`);
    shoppingList.unshift(`Items to Purchase: ${ingredientData.summary.itemsToPurchase}`);

    return shoppingList.join('\n');
  };

  /**
   * Generate and display shopping list
   */
  window.generateShoppingList = async function () {
    try {
      const shoppingData = await window.getCurrentWeekIngredients();

      if (Object.keys(shoppingData.ingredients).length === 0 ||
        (shoppingData.ingredients.Uncategorized?.length === 0 &&
          Object.keys(shoppingData.ingredients).every(key => shoppingData.ingredients[key]?.length === 0))) {
        alert('No meals scheduled for the upcoming period. Please add meals to your calendar first.');
        return;
      }

      const formattedList = window.formatShoppingList(shoppingData);
      showShoppingListModal(formattedList, shoppingData);

      return shoppingData;

    } catch (error) {
      console.error('Error generating shopping list:', error);
      alert('Error generating shopping list. Check console for details.');
    }
  };

  /**
   * Display shopping list in a modal
   */
  function showShoppingListModal(shoppingListText, shoppingData) {
    // Create modal if it doesn't exist
    let modal = document.getElementById('shoppingListModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'shoppingListModal';
      modal.className = 'modal';
      modal.innerHTML = `
        <div class="modal-content" style="width: 90%; max-width: 1000px; max-height: 80vh;">
          <span class="close">&times;</span>
          <h2>Shopping List</h2>
          <div style="margin-bottom: 10px;">
            <button id="printShoppingList" class="btn btn-primary">Print</button>
            <button id="exportShoppingList" class="btn btn-secondary">Export as Text</button>
            <button id="closeShoppingList" class="btn btn-secondary">Close</button>
          </div>
          <pre id="shoppingListContent" style="white-space: pre-wrap; font-family: monospace; max-height: 60vh; overflow: auto; background: #f5f5f5; padding: 15px; border-radius: 5px;"></pre>
        </div>
      `;
      document.body.appendChild(modal);

      // Add close handlers
      modal.querySelector('.close').onclick = () => modal.style.display = 'none';
      modal.querySelector('#closeShoppingList').onclick = () => modal.style.display = 'none';
      modal.querySelector('#printShoppingList').onclick = () => {
        const printContent = document.getElementById('shoppingListContent').innerText;
        const printWindow = window.open('', '_blank');
        printWindow.document.write(`
          <html>
            <head>
              <title>Shopping List - ${new Date().toLocaleDateString()}</title>
              <style>
                body { font-family: monospace; padding: 20px; }
                pre { white-space: pre-wrap; }
              </style>
            </head>
            <body><pre>${printContent}</pre></body>
          </html>
        `);
        printWindow.document.close();
        printWindow.print();
      };
      
      modal.querySelector('#exportShoppingList').onclick = () => {
        const content = document.getElementById('shoppingListContent').innerText;
        const blob = new Blob([content], { type: 'text/plain' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `shopping-list-${new Date().toISOString().split('T')[0]}.txt`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      };
    }

    document.getElementById('shoppingListContent').textContent = shoppingListText;
    modal.style.display = 'block';
  }
  
  // Add this to your database.js to handle cross-page communication
window.refreshGroceryList = function() {
    if (window.location.pathname.includes('index.html')) {
        // If we're on home page, regenerate the list
        if (typeof window.generateAndDisplayGroceryList === 'function') {
            window.generateAndDisplayGroceryList(true);
        } else {
            location.reload();
        }
    }
};

// Listen for messages about meal plan changes
window.addEventListener('message', function(event) {
    if (event.data && event.data.type === 'MEAL_PLAN_CHANGED') {
        window.refreshGroceryList();
    }
});

// Listen for localStorage changes (for cross-tab communication)
window.addEventListener('storage', function(event) {
    if (event.key === 'mealPlanUpdated') {
        window.refreshGroceryList();
    }
});

  // Initial load
  window.loadRecipes();

});