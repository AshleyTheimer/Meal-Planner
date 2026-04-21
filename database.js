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
  async function getIngredientTotalsForDateRange(currentDate = new Date()) {
  try {
    const dateRange = calculateDateRange(currentDate);
    console.log(
      `Fetching ingredients for ${dateRange.start.toLocaleDateString()} to ${dateRange.end.toLocaleDateString()}`
    );

    const meals = await fetchMealsInDateRange(dateRange);
    if (!meals || meals.length === 0) {
      return { ingredientTotals: [], meals: [], dateRange };
    }

    const recipeIds = [...new Set(meals.map(m => m.RecipeID))];
    const recipesWithIngredients = await fetchRecipesWithIngredients(recipeIds);
    const ingredientTotals = calculateIngredientTotals(meals, recipesWithIngredients);

    return {
      ingredientTotals,
      meals,
      dateRange
    };
  } catch (error) {
    console.error('Error in getIngredientTotalsForDateRange:', error);
    return { ingredientTotals: [], meals: [], dateRange: null };
  }
}

async function getNeededIngredientsFromTotals(ingredientTotals) {
  const currentInventory = await fetchCurrentInventory();
  const neededIngredients = calculateNeededQuantities(ingredientTotals, currentInventory);
  const organizedIngredients = await organizeByCategory(neededIngredients);

  return {
    neededIngredients,
    organizedIngredients
  };
}
  
  
  /**
   * Get all ingredients needed for meals from current week through Tuesday
   * Orders on Monday, needs list for Wednesday grocery run
   * @param {Date} currentDate - Reference date (defaults to today)
   * @returns {Promise<Object>} - Organized ingredient list with totals
   */
  window.getCurrentWeekIngredients = async function (currentDate = new Date()) {
    try {
      const { ingredientTotals, meals, dateRange } = await getIngredientTotalsForDateRange(currentDate);
      if (meals.length === 0) {
        console.log('No meals found for this period');
        return {
          ingredients: [],
          summary: {
            totalMeals: 0,
            dateRange,
            generatedDate: new Date().toISOString()
          }
        };
      }

      const { neededIngredients, organizedIngredients } = await getNeededIngredientsFromTotals(ingredientTotals);
      return {
        ingredients: organizedIngredients,
        summary: {
          totalMeals: meals.length,
          dateRange,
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

  // Fetch all meals (breakfast, lunch, dinner) within date range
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

  async function fetchBreakfastForDay(dayID) {
  try {
    const { data, error } = await supabaseClient
      .rpc('get_saved_diets_for_day', { day_id: dayID });

    if (error) {
      console.error('RPC error:', error);
      return [];
    }

    if (!data) return [];
    //console.log(data);
    return data.map(row => ({
      RecipeID: row.recipeid,
      RecipeName: row.recipename,
      BaseServings: row.baseservings,
      CurrentServings: row.currentservings || 1,
      DietID: row.dietid,
      DietName: row.dietname,
      MealTime: 'Breakfast',
      SectionID: row.dietsectionid
    }));

  } catch (error) {
    console.error('Error in fetchBreakfastForDay:', error);
    return [];
  }
}

  async function fetchLunchDinnerForDay(month, day) {
    try {
      const { data, error } = await window.supabaseClient
        .rpc('get_lunch_dinner_for_day', {
          p_month: month,
          p_day: day
        });

      if (error) {
        console.error('RPC error (lunch/dinner):', error);
        return [];
      }

      if (!data) return [];
      
      const servingsElement = document.getElementById("peopleCount");
	  const servings = servingsElement ? servingsElement.value : 1;
      
      return data.map(row => ({
        RecipeID: row.recipeid,
        RecipeName: row.recipename,
        BaseServings: row.baseservings,
        CurrentServings: servings,
        MealTime: row.mealtime,
        SectionID: row.sectionid
      }));

    } catch (error) {
      console.error('Error in fetchLunchDinnerForDay:', error);
      return [];
    }
  }

  // Fetch recipes with their ingredients
  async function fetchRecipesWithIngredients(recipeIds) {
  if (recipeIds.length === 0) return {};

  try {
    const { data, error } = await window.supabaseClient
      .rpc('get_recipes_with_ingredients', {
        recipe_ids: recipeIds
      });

    if (error) {
      console.error('RPC error (recipes):', error);
      return {};
    }

    if (!data) return {};

    // Group by RecipeID
    const recipesMap = {};

    data.forEach(row => {
      const recipeId = row.recipeid;

      if (!recipesMap[recipeId]) {
        recipesMap[recipeId] = [];
      }

      recipesMap[recipeId].push({
        RecipeID: row.recipeid,
        IngredientID: row.ingredientid,
        BaseQtyNeed: row.baseqtyneed,
        Unit: row.unit,
        PrepAdvance: row.prepadvance,
        IngredientOrder: row.ingredientorder,
        INGREDIENTS: {
          Name: row.ingredientname,
          BaseUnit: row.baseunit,
          Calories: row.calories,
          Protein: row.protein
        }
      });
    });

    return recipesMap;

  } catch (error) {
    console.error('Error in fetchRecipesWithIngredients:', error);
    return {};
  }
}

  // Calculate total quantities needed for each ingredient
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

  // Fetch current inventory levels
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
      console.log("inv data: ", data);
      return data;

    } catch (error) {
      console.error('Error in fetchCurrentInventory:', error);
      return [];
    }
  }
  
  function pkgsToQty(numContainers, numInContainer, surplus, QtyInPkg) {
    let packagesAvailable = (numContainers * numInContainer) + surplus;
    let totalQtyAvailable = packagesAvailable * QtyInPkg;
    return totalQtyAvailable;
  }
  
  // Calculate total available quantity for a single item
  function qtyToPkgs(neededQuantity, numInContainer, qtyInPkg) {
    if (!numInContainer || !qtyInPkg) return { fullContainers: 0, leftoverPkgs: 0, roundUpContainers: 0 };
    let totalPkgs = Math.ceil(neededQuantity / qtyInPkg);
    let roundUpContainers = Math.ceil(totalPkgs / numInContainer);
    let fullContainers = Math.floor(totalPkgs / numInContainer);
    let leftoverPkgs = totalPkgs % numInContainer;
    return { fullContainers, leftoverPkgs, roundUpContainers };
  }

  // Calculate needed quantities (total needed minus what's in inventory)
  function calculateNeededQuantities(ingredientTotals, inventory) {
    // Create a map of current inventory by ingredient
    const inventoryMap = new Map();
    inventory.forEach(item => {
      // Calculate total available quantity
      let totalQtyAvailable = pkgsToQty(item.NumUnits, item.NumInUnit, item.SurplusPkgs, item.QtyInPkg);

      inventoryMap.set(item.IngredientID, {
        available: totalQtyAvailable,
        minQty: item.MinQty,
        unit: item.Unit,
        NumInUnit: item.NumInUnit,
        QtyInPkg: item.QtyInPkg
      });
    });

    return ingredientTotals.map(ingredient => {
      const inventory = inventoryMap.get(ingredient.ingredientId);
      let recipeRequires = ingredient.totalQuantity;
      let currentStock = 0;
      let usableStock = 0;
      let neededQuantity = ingredient.totalQuantity;
      let usedUnit = ingredient.unit;
// → always cups → tablespoons
      let suggestedQuantity = 0;

      if (inventory) {
        currentStock = inventory.available;
        usableStock = currentStock - Math.max(0, inventory.minQty);
        console.log(ingredient.ingredientName, "before recipe req", recipeRequires);
        recipeRequires = parseQuantity(convert(ingredient.totalQuantity, ingredient.unit, inventory.unit).quantity);
        usedUnit = inventory.unit;
        console.log("recipe req", recipeRequires);
        neededQuantity = Math.max(0, recipeRequires - usableStock);
        console.log("needed qty ", neededQuantity);
        suggestedQuantity = qtyToPkgs(
          neededQuantity,
          inventory.NumInUnit,
          inventory.QtyInPkg
        );
      }

      return {
        ...ingredient,
        currentStock,
        recipeRequires,
        usedUnit,
        neededQuantity,
        suggestedQuantity,
        needsPurchase: neededQuantity > 0,
        status: neededQuantity === 0 ? 'In Stock' :
          (currentStock > 0 ? 'Partial' : 'Out of Stock')
      };
    });
  }
  
  // Use this function to take out WIL out of inventory
  window.takeOutInventory = async function(currentDate = new Date()) {
    try {
      const { ingredientTotals } = await getIngredientTotalsForDateRange(currentDate);
      if (!ingredientTotals.length) {
        console.log("No ingredients to delete.");
        return;
      }
	  
      const inventory = await fetchCurrentInventory();
      const inventoryMap = new Map();
      inventory.forEach(item => {
        inventoryMap.set(item.IngredientID, item);
      });

      for (const ingredient of ingredientTotals) {
        const invItem = inventoryMap.get(ingredient.ingredientId);
        if (!invItem) continue;

        const usedQty = ingredient.totalQuantity;
        console.log("usedQty: ", usedQty);
        let currentQty = pkgsToQty(invItem.NumUnits, invItem.NumInUnit, invItem.SurplusPkgs, invItem.QtyInPkg);
        console.log("currentQty: ", currentQty);
        let newQty = Math.max(0, currentQty - usedQty);
        console.log("newQty: ", newQty);
        const { fullContainers, leftoverPkgs } = qtyToPkgs(newQty, invItem.NumInUnit, invItem.QtyInPkg);
        console.log("fullContainers: ", fullContainers);
        console.log("leftoverPkgs: ", leftoverPkgs);
        await window.supabaseClient
          .from('INVENTORY_ITEMS')
          .update({
            NumUnits: fullContainers,
            SurplusPkgs: leftoverPkgs,
            LastUpdate: new Date().toISOString().split('T')[0]
          })
          .eq('ItemID', invItem.ItemID);
      }
	  await window.setLastInventoryDeductionDate(new Date());
      console.log("Inventory updated and deduction date recorded!");
    } catch (error) {
      console.error("Error consuming inventory:", error);
    }
  };
  // use: await window.takeOutInventory()
  
  // Use this function to enter WIL into inventory
 window.enterGroceriesIntoInventory = async function(currentDate = new Date()) {
  const increasedIds = [];
  try {
    const result = await getIngredientTotalsForDateRange(currentDate);
    const ingredientTotals = result?.ingredientTotals || [];
    if (!ingredientTotals.length) {
      console.log("No ingredients to add.");
      // Even if no ingredients were added, mark it as done for the week
      await window.setLastInventoryAdditionDate(new Date());
      return increasedIds;
    }

      const inventory = await fetchCurrentInventory();
	  
	//Ensure inventory is an array before iterating
    if (!Array.isArray(inventory)) {
      console.error('fetchCurrentInventory did not return an array:', inventory);
      return increasedIds;
    }
      const inventoryMap = new Map();
      inventory.forEach(item => {
        inventoryMap.set(item.IngredientID, item);
      });

      for (const ingredient of ingredientTotals) {
        const invItem = inventoryMap.get(ingredient.ingredientId);
        if (!invItem) continue;

        const usedQty = ingredient.totalQuantity;
        console.log("usedQty: ", usedQty);

        let currentQty = pkgsToQty(invItem.NumUnits, invItem.NumInUnit, invItem.SurplusPkgs, invItem.QtyInPkg);
        let usableStock = currentQty - Math.max(0, invItem.MinQty * invItem.QtyInPkg);
        let neededQuantity = Math.max(0, usedQty - usableStock);

        if (neededQuantity > 0) {
          console.log("currentQty: ", currentQty);
          console.log("neededQuantity: ", neededQuantity);

          let newQty = neededQuantity + currentQty;
          console.log("newQty: ", newQty);

          const { roundUpContainers } = qtyToPkgs(newQty, invItem.NumInUnit, invItem.QtyInPkg);
          console.log("roundUpContainers: ", roundUpContainers);

          await window.supabaseClient
            .from('INVENTORY_ITEMS')
            .update({
              NumUnits: roundUpContainers,
              LastUpdate: new Date().toISOString().split('T')[0]
            })
            .eq('ItemID', invItem.ItemID);

          console.log("Inventory updated!");
        }
      }
	  
	   await window.setLastInventoryAdditionDate(new Date());
    console.log('✅ Last inventory addition date saved');
	localStorage.setItem('recentlyIncreasedIds', JSON.stringify(increasedIds));
	  
	  return increasedIds;

	  // end for loop
    } catch (error) {
      console.error("Error entering inventory:", error);
	  return increasedIds; // always return an array
    }
  };
  // use: await window.enterGroceriesIntoInventory()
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
      organized.Uncategorized = [];

      // Group ingredients (you may want to enhance this by joining with INVENTORY_ITEMS)
      ingredients.forEach(ingredient => {
        // For now, put all in uncategorized
        organized.Uncategorized.push(ingredient);
      });

      return organized;

    } catch (error) {
      console.error('Error in organizeByCategory:', error);
      return { uncategorized: ingredients };
    }
  }

  ///**
  // * Format ingredients for display (creates a shopping list)
  // */
  //window.formatShoppingList = function (ingredientData) {
  //  const shoppingList = [];
//
  //  // Flatten the categorized ingredients
  //  Object.entries(ingredientData.ingredients).forEach(([category, ingredients]) => {
  //    console.log(ingredient.suggestedQuantity);
  //        console.log(ingredient.neededQuantity);
  //    if (ingredients.length === 0) return;
//
  //    shoppingList.push(`\n=== ${category} ===`);
  //    
  //    ingredients.forEach(ingredient => {
  //      if (ingredient.needsPurchase) {
  //        shoppingList.push(
  //          `${ingredient.ingredientName}: ${ingredient.neededQuantity.toFixed(2)} ${ingredient.unit} ` +
  //          `(Need ${ingredient.neededQuantity.toFixed(2)}, Have ${ingredient.currentStock.toFixed(2)}) `
  //        );
  //        
  //        // List which recipes this is for
  //        ingredient.recipes.forEach(recipe => {
  //          const dateStr = recipe.date.toLocaleDateString();
  //          shoppingList.push(`  └─ ${recipe.recipeName} (${recipe.mealType}, ${dateStr}): ${recipe.quantity.toFixed(2)} ${ingredient.unit}`);
  //        });
  //      }
  //    });
  //  });
//
  //  // Add summary
  //  shoppingList.unshift('\n=== SHOPPING LIST ===');
  //  shoppingList.unshift(`Generated: ${new Date().toLocaleString()}`);
  //  shoppingList.unshift(`Period: ${ingredientData.summary.dateRange.start.toLocaleDateString()} - ${ingredientData.summary.dateRange.end.toLocaleDateString()}`);
  //  shoppingList.unshift(`Total Meals: ${ingredientData.summary.totalMeals}`);
  //  shoppingList.unshift(`Items to Purchase: ${ingredientData.summary.itemsToPurchase}`);
//
  //  return shoppingList.join('\n');
  //};

  ///**
  // * Generate and display shopping list
  // */
  //window.generateShoppingList = async function () {
  //  try {
  //    const shoppingData = await window.getCurrentWeekIngredients();
//
  //    if (Object.keys(shoppingData.ingredients).length === 0 ||
  //      (shoppingData.ingredients.Uncategorized?.length === 0 &&
  //        Object.keys(shoppingData.ingredients).every(key => shoppingData.ingredients[key]?.length === 0))) {
  //      alert('No meals scheduled for the upcoming period. Please add meals to your calendar first.');
  //      return;
  //    }
//
  //    const formattedList = window.formatShoppingList(shoppingData);
  //    showShoppingListModal(formattedList, shoppingData);
//
  //    return shoppingData;
//
  //  } catch (error) {
  //    console.error('Error generating shopping list:', error);
  //    alert('Error generating shopping list. Check console for details.');
  //  }
  //};

  /**
   * Display shopping list in a modal
   */
  //function showShoppingListModal(shoppingListText, shoppingData) {
  //  // Create modal if it doesn't exist
  //  let modal = document.getElementById('shoppingListModal');
  //  if (!modal) {
  //    modal = document.createElement('div');
  //    modal.id = 'shoppingListModal';
  //    modal.className = 'modal';
  //    modal.innerHTML = `
  //      <div class="modal-content" style="width: 90%; max-width: 1000px; max-height: 80vh;">
  //        <span class="close">&times;</span>
  //        <h2>Shopping List</h2>
  //        <div style="margin-bottom: 10px;">
  //          <button id="printShoppingList" class="btn btn-primary">Print</button>
  //          <button id="exportShoppingList" class="btn btn-secondary">Export as Text</button>
  //          <button id="closeShoppingList" class="btn btn-secondary">Close</button>
  //        </div>
  //        <pre id="shoppingListContent" style="white-space: pre-wrap; font-family: monospace; max-height: 60vh; overflow: auto; background: #f5f5f5; padding: 15px; border-radius: 5px;"></pre>
  //      </div>
  //    `;
  //    document.body.appendChild(modal);
//
  //    // Add close handlers
  //    modal.querySelector('.close').onclick = () => modal.style.display = 'none';
  //    modal.querySelector('#closeShoppingList').onclick = () => modal.style.display = 'none';
  //    modal.querySelector('#printShoppingList').onclick = () => {
  //      const printContent = document.getElementById('shoppingListContent').innerText;
  //      const printWindow = window.open('', '_blank');
  //      printWindow.document.write(`
  //        <html>
  //          <head>
  //            <title>Shopping List - ${new Date().toLocaleDateString()}</title>
  //            <style>
  //              body { font-family: monospace; padding: 20px; }
  //              pre { white-space: pre-wrap; }
  //            </style>
  //          </head>
  //          <body><pre>${printContent}</pre></body>
  //        </html>
  //      `);
  //      printWindow.document.close();
  //      printWindow.print();
  //    };
  //    
  //    modal.querySelector('#exportShoppingList').onclick = () => {
  //      const content = document.getElementById('shoppingListContent').innerText;
  //      const blob = new Blob([content], { type: 'text/plain' });
  //      const url = URL.createObjectURL(blob);
  //      const a = document.createElement('a');
  //      a.href = url;
  //      a.download = `shopping-list-${new Date().toISOString().split('T')[0]}.txt`;
  //      document.body.appendChild(a);
  //      a.click();
  //      document.body.removeChild(a);
  //      URL.revokeObjectURL(url);
  //    };
  //  }
//
  //  document.getElementById('shoppingListContent').textContent = shoppingListText;
  //  modal.style.display = 'block';
  //}
  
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


// ===============================
// INVENTORY FUNCTIONALITY
// ===============================

/**
 * Fetch all inventory items from the database
 * @returns {Promise<Array>} - Array of inventory items with full details
 */
// database.js - Update the fetchInventoryItems function

window.fetchInventoryItems = async function() {
    if (!window.supabaseClient) {
        console.error('Supabase client not initialized');
        return [];
    }
    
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
                CatID,
				Location,
                INGREDIENTS (
                    IngredientID,
                    Name,
                    BaseUnit,
                    NutritionBaseServing,
                    Calories,
                    Protein
                ),
                INVENTORY_CATEGORIES (
					CatID,
					Name,
					DefaultLocation
				)
            `)
            .order('ItemID');

        if (error) {
            console.error('Error fetching inventory items:', error);
            return [];
        }

        // Transform data to match the table structure
        const transformedData = data.map(item => ({
            id: item.ItemID,
            Name: item.INGREDIENTS?.Name || 'Unknown',
            category: item.INVENTORY_CATEGORIES?.Name || 'Uncategorized',
            UnitType: item.Unit || 'Package',      // This is the measurement unit (from database Unit field)
            NumUnits: item.NumUnits || 0,          // This is the quantity number
            NumInUnit: item.NumInUnit || 0,
            SurplusPkgs: item.SurplusPkgs || 0,
            QtyInPkgs: item.QtyInPkg || 0,
            UnitOz: parseFloat(item.Unit) || 0,    // This might need to be separate if Unit is for measurement
            MinQty: item.MinQty || 0,
            IngredientID: item.IngredientID,
            CatID: item.CatID,
			location: item.Location,
            LastUpdate: item.LastUpdate
        }));

        console.log(`Fetched ${transformedData.length} inventory items`);
        console.log('First item sample:', transformedData[0]); // Debug log
        return transformedData;

    } catch (error) {
        console.error('Error in fetchInventoryItems:', error);
        return [];
    }
};

/**
 * Add a new inventory item to the database
 * @param {Object} itemData - Inventory item data
 * @returns {Promise<Object>} - Created item
 */
// In addInventoryItem function, update the processedItem mapping:

window.addInventoryItem = async function(itemData) {
    if (!window.supabaseClient) {
        console.error('Supabase client not initialized');
        return { success: false, error: 'Database not connected' };
    }

    try {
        // ---- Ingredient lookup (case‑insensitive, with fallback) ----
        let ingredientId = itemData.IngredientID;
        if (!ingredientId && itemData.Name) {
            const searchName = itemData.Name.trim();
            console.log('Looking up ingredient:', searchName);

            // 1. Try exact case‑insensitive match
            let { data: ingredient, error } = await window.supabaseClient
                .from('INGREDIENTS')
                .select('IngredientID')
                .ilike('Name', searchName)
                .maybeSingle();

            // 2. If not found, try broader pattern match (e.g., "Broccoli, raw" vs "Broccoli")
            if (!ingredient && !error) {
                const result = await window.supabaseClient
                    .from('INGREDIENTS')
                    .select('IngredientID')
                    .ilike('Name', `%${searchName}%`)
                    .limit(1);
                ingredient = result.data?.[0];
                error = result.error;
            }

            if (error) {
                console.error('Error looking up ingredient:', error);
                return { success: false, error: error.message };
            }

            if (ingredient) {
                ingredientId = ingredient.IngredientID;
            } else {
                // Helpful error – list available ingredients
                const { data: allNames } = await window.supabaseClient
                    .from('INGREDIENTS')
                    .select('Name')
                    .order('Name');
                const nameList = allNames?.map(i => i.Name).join(', ') || 'none';
                console.error('Available ingredients:', nameList);
                return {
                    success: false,
                    error: `Ingredient "${searchName}" does not exist. Available: ${nameList.substring(0, 200)}...`
                };
            }
        }

        // ---- Category lookup / creation (unchanged) ----
        let catId = itemData.CatID;
        if (!catId && itemData.category) {
            const { data: category } = await window.supabaseClient
                .from('INVENTORY_CATEGORIES')
                .select('CatID')
                .eq('Name', itemData.category)
                .eq('DefaultLocation', itemData.location)
                .maybeSingle();

            if (category) {
                catId = category.CatID;
            } else {
                const { data: newCategory, error: catError } = await window.supabaseClient
                    .from('INVENTORY_CATEGORIES')
                    .insert([{ Name: itemData.category, DefaultLocation: itemData.location }])
                    .select()
                    .single();

                if (catError) {
                    console.error('Error creating category:', catError);
                } else {
                    catId = newCategory.CatID;
                }
            }
        }

        // ---- Insert the inventory item ----
        const { data, error } = await window.supabaseClient
            .from('INVENTORY_ITEMS')
            .insert([{
                IngredientID: ingredientId,
                NumUnits: Number(itemData.NumUnits) || 0,
                NumInUnit: Number(itemData.NumInUnit) || 0,
                SurplusPkgs: Number(itemData.SurplusPkgs) || 0,
                QtyInPkg: Number(itemData.QtyInPkgs) || 0,
                Unit: itemData.UnitType || 'Package',
                MinQty: Number(itemData.MinQty) || 0,
                CatID: catId,
                Location: itemData.location || 'Miscellaneous',
                LastUpdate: new Date().toISOString().split('T')[0]
            }])
            .select()
            .single();

        if (error) {
            console.error('Error adding inventory item:', error);
            return { success: false, error: error.message };
        }

        console.log('Inventory item added successfully:', data);
        return { success: true, data };

    } catch (error) {
        console.error('Error in addInventoryItem:', error);
        return { success: false, error: error.message };
    }
};

// Update the updateInventoryItem function similarly:

window.updateInventoryItem = async function(itemId, updates) {
    if (!window.supabaseClient) {
        console.error('Supabase client not initialized');
        return { success: false, error: 'Database not connected' };
    }
    
    try {
        // Prepare update data – map frontend fields to database fields
        const updateData = {};
        
        if (updates.NumUnits !== undefined) updateData.NumUnits = Number(updates.NumUnits);
        if (updates.SurplusPkgs !== undefined) updateData.SurplusPkgs = Number(updates.SurplusPkgs);
        if (updates.QtyInPkgs !== undefined) updateData.QtyInPkg = Number(updates.QtyInPkgs);
        if (updates.UnitType !== undefined) updateData.Unit = updates.UnitType;
        if (updates.MinQty !== undefined) updateData.MinQty = Number(updates.MinQty);
        if (updates.NumInUnit !== undefined) updateData.NumInUnit = Number(updates.NumInUnit);
        if (updates.location !== undefined) updateData.Location = updates.location;
        
        // Always update LastUpdate
        updateData.LastUpdate = new Date().toISOString().split('T')[0];
        
        // Handle category change (same as before)
        if (updates.category) {
            let location = updates.location;
            if (!location) {
                const { data: currentItem } = await window.supabaseClient
                    .from('INVENTORY_ITEMS')
                    .select('Location')
                    .eq('ItemID', itemId)
                    .single();
                if (currentItem) location = currentItem.Location;
            }
            const { data: category } = await window.supabaseClient
                .from('INVENTORY_CATEGORIES')
                .select('CatID')
                .eq('Name', updates.category)
                .eq('DefaultLocation', location)
                .single();
            if (category) {
                updateData.CatID = category.CatID;
            } else {
                const { data: newCategory, error: catError } = await window.supabaseClient
                    .from('INVENTORY_CATEGORIES')
                    .insert([{ Name: updates.category, DefaultLocation: location }])
                    .select()
                    .single();
                if (catError) {
                    console.error('Error creating category:', catError);
                    return { success: false, error: catError.message };
                }
                updateData.CatID = newCategory.CatID;
            }
        }
        
        // Handle ingredient name change → change IngredientID, never rename the ingredient
        if (updates.Name) {
		const trimmedName = updates.Name.trim();
		const { data: ingredient, error: lookupError } = await window.supabaseClient
			.from('INGREDIENTS')
			.select('IngredientID')
			.ilike('Name', trimmedName)   // ← case‑insensitive
			.maybeSingle();

		if (lookupError || !ingredient) {
			return { success: false, error: `Ingredient "${trimmedName}" does not exist.` };
		}
		updateData.IngredientID = ingredient.IngredientID;
	}
        
        // Update inventory item
        const { data, error } = await window.supabaseClient
            .from('INVENTORY_ITEMS')
            .update(updateData)
            .eq('ItemID', itemId)
            .select()
            .single();
        
        if (error) {
            console.error('Error updating inventory item:', error);
            return { success: false, error: error.message };
        }
        
        console.log('Inventory item updated successfully');
        return { success: true, data };
        
    } catch (error) {
        console.error('Error in updateInventoryItem:', error);
        return { success: false, error: error.message };
    }
};
/**
 * Delete an inventory item
 * @param {number} itemId - Item ID to delete
 * @returns {Promise<Object>} - Deletion result
 */
window.deleteInventoryItem = async function(itemId) {
    try {
        const { error } = await window.supabaseClient
            .from('INVENTORY_ITEMS')
            .delete()
            .eq('ItemID', itemId);
        
        if (error) throw error;
        
        console.log('Inventory item deleted successfully');
        return { success: true };
        
    } catch (error) {
        console.error('Error deleting inventory item:', error);
        return { success: false, error: error.message };
    }
};

/**
 * Calculate total quantity for an inventory item
 * @param {Object} item - Inventory item
 * @returns {number} - Total quantity available
 */
window.calculateTotalQuantity = function(item) {
    const mainStock = item.NumUnits * item.NumInUnit;
    const surplusStock = item.SurplusPkgs * item.QtyInPkgs;
    return mainStock + surplusStock;
};

/**
 * Check if inventory is below minimum for any items
 * @returns {Promise<Array>} - Items below minimum quantity
 */
window.checkLowInventory = async function() {
    try {
        const inventory = await window.fetchInventoryItems();
        
        const lowItems = inventory.filter(item => {
            const totalQty = window.calculateTotalQuantity(item);
            return totalQty < item.MinQty;
        });
        
        return lowItems;
        
    } catch (error) {
        console.error('Error checking low inventory:', error);
        return [];
    }
};

/**
 * Bulk update inventory quantities
 * @param {Array} updates - Array of {itemId, field, value} updates
 * @returns {Promise<Object>} - Update results
 */
window.bulkUpdateInventory = async function(updates) {
    const results = [];
    
    for (const update of updates) {
        const result = await window.updateInventoryItem(update.itemId, {
            [update.field]: update.value
        });
        results.push({ ...update, success: result.success, error: result.error });
    }
    
    return {
        success: results.every(r => r.success),
        results
    };
};

/**
 * Sync inventory table with database
 * This function updates the Tabulator table with current database data
 */
window.syncInventoryTable = async function(table) {
    try {
        // Show loading indicator
        if (table) {
            table.setData([]);
            table.setDataLoading(true);
        }
        
        // Fetch latest inventory data
        const inventoryData = await window.fetchInventoryItems();
        
        // Update table if provided
        if (table && inventoryData.length > 0) {
            table.setData(inventoryData);
            console.log(`Synced ${inventoryData.length} inventory items`);
        }
        
        return inventoryData;
        
    } catch (error) {
        console.error('Error syncing inventory table:', error);
        return [];
    } finally {
        if (table) {
            table.setDataLoading(false);
        }
    }
};

/**
 * Auto-refresh inventory table every 5 minutes
 * @param {Object} table - Tabulator table instance
 * @param {boolean} start - Start or stop auto-refresh
 */
let inventoryRefreshInterval = null;

window.startInventoryAutoRefresh = function(table, intervalMinutes = 5) {
    if (inventoryRefreshInterval) {
        clearInterval(inventoryRefreshInterval);
    }
    
    inventoryRefreshInterval = setInterval(async () => {
        console.log('Auto-refreshing inventory data...');
        await window.syncInventoryTable(table);
    }, intervalMinutes * 60 * 1000);
};

window.stopInventoryAutoRefresh = function() {
    if (inventoryRefreshInterval) {
        clearInterval(inventoryRefreshInterval);
        inventoryRefreshInterval = null;
    }
};

/**
 * Export inventory data to CSV
 */
window.exportInventoryToCSV = async function() {
    try {
        const inventory = await window.fetchInventoryItems();
        
        const headers = ['ID', 'Name', 'Category', 'Units', 'Surplus Pkgs', 'Qty in Pkgs', 'Unit Oz', 'Min Qty', '# in Unit', 'Total Quantity'];
        
        const csvRows = [headers];
        
        inventory.forEach(item => {
            const totalQty = window.calculateTotalQuantity(item);
            csvRows.push([
                item.id,
                item.Name,
                item.category,
                item.Units,
                item.SurplusPkgs,
                item.QtyInPkgs,
                item.UnitOz,
                item.MinQty,
                item.NumInUnit,
                totalQty
            ]);
        });
        
        const csvContent = csvRows.map(row => row.join(',')).join('\n');
        const blob = new Blob([csvContent], { type: 'text/csv' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `inventory-export-${new Date().toISOString().split('T')[0]}.csv`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        
        return { success: true, data: inventory };
        
    } catch (error) {
        console.error('Error exporting inventory:', error);
        return { success: false, error: error.message };
    }
};

/**
 * Import inventory data from CSV (to be implemented based on format)
 */
window.importInventoryFromCSV = async function(file) {
    // Implementation for CSV import would go here
    console.log('CSV import not yet implemented');
};

/**
 * Remove empty categories (categories with no inventory items)
 * @returns {Promise<Object>} - Result with count of removed categories
 */
window.removeEmptyCategories = async function() {
    if (!window.supabaseClient) {
        console.error('Supabase client not initialized');
        return { success: false, error: 'Database not connected', removedCount: 0 };
    }
    
    try {
        // Get all categories
        const { data: categories, error: catError } = await window.supabaseClient
            .from('INVENTORY_CATEGORIES')
            .select('CatID, Name');
        
        if (catError) {
            console.error('Error fetching categories:', catError);
            return { success: false, error: catError.message, removedCount: 0 };
        }
        
        // Get all CatIDs from inventory items
        const { data: items, error: itemError } = await window.supabaseClient
            .from('INVENTORY_ITEMS')
            .select('CatID');
        
        if (itemError) {
            console.error('Error fetching inventory items:', itemError);
            return { success: false, error: itemError.message, removedCount: 0 };
        }
        
        // Create a set of CatIDs that have items
        const catIdsWithItems = new Set(items.map(item => item.CatID));
        
        // Find categories without any items
        const emptyCategories = categories.filter(cat => !catIdsWithItems.has(cat.CatID));
        
        if (emptyCategories.length === 0) {
            console.log('No empty categories found');
            return { success: true, removedCount: 0 };
        }
        
        // Delete empty categories
        const categoryIds = emptyCategories.map(cat => cat.CatID);
        const { error: deleteError } = await window.supabaseClient
            .from('INVENTORY_CATEGORIES')
            .delete()
            .in('CatID', categoryIds);
        
        if (deleteError) {
            console.error('Error deleting empty categories:', deleteError);
            return { success: false, error: deleteError.message, removedCount: 0 };
        }
        
        console.log(`Removed ${categoryIds.length} empty categories`);
        return { success: true, removedCount: categoryIds.length };
        
    } catch (error) {
        console.error('Error in removeEmptyCategories:', error);
        return { success: false, error: error.message, removedCount: 0 };
    }
};   // <-- Only ONE closing brace + semicolon here

/* 
// ===============================
// LAST INVENTORY DEDUCTION TRACKING
// ===============================

window.getLastInventoryDeductionDate = async function () {
  try {
    const { data, error } = await window.supabaseClient
      .from('SYSTEM_STATE')
      .select('value')
      .eq('key', 'last_inventory_deduction')
      .single();
    if (error || !data) return null;
    return new Date(data.value);
  } catch (e) {
    console.warn('Could not fetch last deduction date, using localStorage fallback');
    const stored = localStorage.getItem('lastInventoryDeduction');
    return stored ? new Date(stored) : null;
  }
};

window.setLastInventoryDeductionDate = async function (date) {
  const dateStr = date.toISOString().split('T')[0];
  try {
    await window.supabaseClient
      .from('SYSTEM_STATE')
      .upsert({ key: 'last_inventory_deduction', value: dateStr }, { onConflict: 'key' });
  } catch (e) {
    console.warn('DB save failed, using localStorage fallback');
  }
  localStorage.setItem('lastInventoryDeduction', dateStr);
};

*/

// ===============================
// LAST INVENTORY ADDITION TRACKING
// ===============================

// --- Updated Date Tracking Functions in database.js ---

// Retrieve the last addition date from the database (with localStorage fallback)
window.getLastInventoryAdditionDate = async function () {
  try {
    const { data, error } = await window.supabaseClient
      .from('SYSTEM_STATE')
      .select('value')
      .eq('key', 'last_inventory_addition')
      .maybeSingle();

    if (data && data.value) return data.value;
  } catch (e) {
    console.warn("Database fetch failed, falling back to localStorage");
  }
  return localStorage.getItem('lastInventoryAddition') || null;
};

// Save the last addition date to the database and localStorage
window.setLastInventoryAdditionDate = async function (date) {
  const dateStr = date.toISOString().split('T')[0];
  
  // 1. Save to localStorage for immediate UI feedback
  localStorage.setItem('lastInventoryAddition', dateStr);

  // 2. Save to database for cross-device persistence
  try {
    await window.supabaseClient
      .from('SYSTEM_STATE')
      .upsert({ 
        key: 'last_inventory_addition', 
        value: dateStr,
        updated_at: new Date().toISOString() 
      }, { onConflict: 'key' });
  } catch (e) {
    console.error("Failed to save addition date to DB:", e);
  }
};








// Modify enterGroceriesIntoInventory to return the IDs of increased items
window.enterGroceriesIntoInventory = async function(currentDate = new Date()) {
  const increasedIds = [];
  try {
    const result = await getIngredientTotalsForDateRange(currentDate);
    const ingredientTotals = result?.ingredientTotals || [];
    
    if (!ingredientTotals.length) {
      console.log("No ingredients to add.");
      // Even if nothing needed adding, we mark it as "checked" for the week
      await window.setLastInventoryAdditionDate(new Date());
      return increasedIds;
    }

    const inventory = await fetchCurrentInventory();
    const inventoryMap = new Map();
    inventory.forEach(item => {
      inventoryMap.set(item.IngredientID, item);
    });

    for (const ingredient of ingredientTotals) {
      const invItem = inventoryMap.get(ingredient.ingredientId);
      if (!invItem) continue;

      const usedQty = ingredient.totalQuantity;
      let currentQty = pkgsToQty(invItem.NumUnits, invItem.NumInUnit, invItem.SurplusPkgs, invItem.QtyInPkg);
      let usableStock = currentQty - Math.max(0, invItem.MinQty * invItem.QtyInPkg);
      let neededQuantity = Math.max(0, usedQty - usableStock);

      if (neededQuantity > 0) {
        let newQty = neededQuantity + currentQty;
        const newFullContainers = Math.floor(newQty / invItem.NumInUnit);
        const newSurplus = newQty % invItem.NumInUnit;

        await window.supabaseClient
          .from('INVENTORY_ITEMS')
          .update({
            NumUnits: newFullContainers,
            SurplusPkgs: newSurplus,
            LastUpdate: new Date().toISOString().split('T')[0]
          })
          .eq('ItemID', invItem.ItemID);

        increasedIds.push(invItem.ItemID);
      }
    }

    // Step 2 Fix: Save the completion date only after the loop finishes 
	console.log('📦 enterGroceriesIntoInventory: about to save date');
    await window.setLastInventoryAdditionDate(new Date());
	console.log('📦 enterGroceriesIntoInventory: date saved');
    
    // Save the list of changed items for highlighting in the inventory page
    localStorage.setItem('recentlyIncreasedIds', JSON.stringify(increasedIds));

    if (increasedIds.length === 0) {
      console.log("All required ingredients already in stock – no changes made.");
    } else {
      console.log(`Inventory updated: ${increasedIds.length} items increased.`);
    }

  } catch (error) {
    // If there is a database error, the date won't be set, and the button stays visible
    console.error("Error entering inventory:", error);
  }

  return increasedIds;
};

// LAST INVENTORY DEDUCTION
window.getLastInventoryDeductionDate = function () {
  return localStorage.getItem('lastInventoryDeduction') || null;
};
window.setLastInventoryDeductionDate = function (date) {
  const dateStr = date.toISOString().split('T')[0];
  localStorage.setItem('lastInventoryDeduction', dateStr);
};

// LAST INVENTORY ADDITION
window.getLastInventoryAdditionDate = function () {
  return localStorage.getItem('lastInventoryAddition') || null;
};

window.setLastInventoryAdditionDate = function (date) {
  const dateStr = date.toISOString().split('T')[0];
  console.log(`✅ setLastInventoryAdditionDate writing: ${dateStr}`);
  localStorage.setItem('lastInventoryAddition', dateStr);
};