// Javascript for add ingredient modal


// function to make ingredient have first letter of each new word capitalized in db

function toTitleCase(str) {
    return str
        .toLowerCase()
        .split(" ")
        .filter(word => word.length > 0)
        .map(word => word.charAt(0).toUpperCase() + word.slice(1))
        .join(" ");
}

function clearIngredientModal() {
    const form = document.getElementById("ingredientForm");
    if (form) form.reset();

    const nameUpdate = document.getElementById("nameSearchUpdate");
    if (nameUpdate) nameUpdate.textContent = "";

    const nameSpinner = document.getElementById("nameSearchUpdateSpinner");
    if (nameSpinner) nameSpinner.style.display = "none";

    const ingredientUpdate = document.getElementById("ingredientSearchUpdate");
    if (ingredientUpdate) ingredientUpdate.style.display = "none";

    const yesBtn = document.getElementById("yesBtn");
    const noBtn = document.getElementById("noBtn");

    if (yesBtn) yesBtn.onclick = null;
    if (noBtn) noBtn.onclick = null;
}

function openModal() {
    document.getElementById("ingredientModal").style.display = "block";
}

function closeModal() {
    clearIngredientModal();
    document.getElementById("ingredientModal").style.display = "none";
}


let currentSearchId = 0;

async function searchUSDA(name) {
    const updateEl = document.getElementById(getUpdateElementId());
    updateEl.textContent = "Searching for ingredient information.";

    const response = await fetch(
        `https://api.nal.usda.gov/fdc/v1/foods/search?query=${name}&dataType=Foundation&api_key=sNbHK9HG22FSe5DlfO25RiPhoMe64ECUUpd3GyFh`
    );

    const data = await response.json();
    return data.foods;
}

async function getFoodDetails(fdcId) {
    const response = await fetch(
        `https://api.nal.usda.gov/fdc/v1/food/${fdcId}?api_key=sNbHK9HG22FSe5DlfO25RiPhoMe64ECUUpd3GyFh`
    );

    return await response.json();
}

function extractNutrition(foodData) {
    const nutrients = foodData.foodNutrients || [];

    const calories = nutrients.find(n =>
        n.nutrient?.name?.toLowerCase().includes("energy")
    )?.amount;

    const protein = nutrients.find(n =>
        n.nutrient?.name?.toLowerCase().includes("protein")
    )?.amount;

    if (!calories || !protein) return null;

    return {
        Calories: calories,
        Protein: protein
    };
}

async function doUSDAQuery(query, searchId) {
    const updateEl = document.getElementById(getUpdateElementId());
    const spinner = document.getElementById(getSpinnerId());

    if (query.length < 3) {
        updateEl.textContent = "Please enter at least 3 characters.";
        return;
    }

    try {
        spinner.style.display = "block";
        updateEl.textContent = "Searching for ingredient information...";

        const foods = await searchUSDA(query);

        if (searchId !== currentSearchId) return;

        spinner.style.display = "none";

        if (!foods || foods.length === 0) {
            updateEl.textContent = "No ingredients found yet. Please enter manually.";
            return;
        }

        let selectedFood =
            foods.find(f => f.description.toLowerCase() === query.toLowerCase()) ||
            foods.find(f => f.description.toLowerCase().startsWith(query.toLowerCase())) ||
            foods.find(f => f.description.toLowerCase().includes(query.toLowerCase())) ||
            foods[0];

        const foodDetails = await getFoodDetails(selectedFood.fdcId);
        const nutrition = extractNutrition(foodDetails);

        if (!nutrition) {
            updateEl.textContent = "Nutrition data incomplete. Please enter manually.";
            return;
        }
        
        updateEl.innerHTML = `Do you want to use the data for <em>"${foodDetails.description}"</em>?`;
        
        const yesBtn = document.getElementById("yesBtn");
        yesBtn.style.display = "block";
        yesBtn.onclick = function () {
            yesBtn.style.display = "none";
            noBtn.style.display = "none";
            updateEl.innerHTML = `Ingredient info for <em>"${foodDetails.description}"</em> used.`;
            document.querySelector('input[name="ingr_amount"]').value = 100;
            document.querySelector('select[name="ingr-measurement"]').value = "g";
            document.querySelector('input[name="calories"]').value = nutrition.Calories.toFixed(2);
            document.querySelector('input[name="protein"]').value = nutrition.Protein.toFixed(2);
        };
        
        const noBtn = document.getElementById("noBtn");
        noBtn.style.display = "block";
        noBtn.onclick = function () {
            yesBtn.style.display = "none";
            noBtn.style.display = "none";
            updateEl.textContent = "";
            document.querySelector('[name="ingr_amount"]').value = "";
            document.querySelector('[name="ingr-measurement"]').selectedIndex = 0; // "Select"
            document.querySelector('[name="calories"]').value = 0;
            document.querySelector('[name="protein"]').value = 0;
        };
        
    } catch (err) {
        console.error(err);
        updateEl.textContent = "Unable to retrieve nutrition data.";
    }
}

function searchIngredient() {
    const query = document.getElementById("ingredientName").value.trim();
    currentSearchId++;
    doUSDAQuery(query, currentSearchId);
}


function setupIngredientFormHandler(allIngredients) {
    document.getElementById("ingredientForm")
        .addEventListener("submit", async function(e) {

        e.preventDefault();

        // const ingrName = document.querySelector("#ingredientName").value.trim();
		const rawName = document.querySelector("#ingredientName").value.trim();
		const ingrName = toTitleCase(rawName);
		
		// Check if ingredient already exists
		const { data: existing, error: checkError } = await window.supabaseClient
			.from("INGREDIENTS")
			.select("IngredientID")
			.ilike("Name", ingrName)   // case-insensitive match
			.maybeSingle();

		if (checkError) throw checkError;

		if (existing) {
			alert("Ingredient already exists in the database!");
			return; // Does not insert
		}
		
        const calories = document.querySelector("input[name='calories']").value;
        const protein = document.querySelector("input[name='protein']").value;

        try {
				const ingrAmount = document.querySelector("input[name='ingr_amount']").value;
				const ingrUnit = document.querySelector("select[name='ingr-measurement']").value;

				const { data: ingrData, error } = await window.supabaseClient
					.from("INGREDIENTS")
					.insert([{
						Name: ingrName,
						BaseUnit: ingrUnit,
						NutritionBaseServing: ingrAmount,
						Calories: calories,
						Protein: protein
					}])
					.select()
					.single();

            if (error) throw error;

            const ingredientId = ingrData.IngredientID;

            const checkboxes = document.querySelectorAll('input[name="Allergen"]:checked');
            const selectedValues = Array.from(checkboxes).map(cb => parseInt(cb.value));

            if (selectedValues.length > 0) {
                await window.supabaseClient
                    .from("ALLERGENS")
                    .insert(selectedValues.map(dietId => ({
                        IngredientID: ingredientId,
                        DietID: dietId
                    })));
            }

            alert("Ingredient saved!");
            //ingredientForm.reset();
            closeModal();

            // update global ingredient list
            if (allIngredients) {
                allIngredients.push(ingrData);
            }

        } catch (err) {
            console.error(err);
            alert("Error saving ingredient.");
        }
    });
}


function getUpdateElementId() {
    return document.getElementById("ingredientSearchUpdate")
        ? "ingredientSearchUpdate"
        : "nameSearchUpdate";
}

function getSpinnerId() {
    return document.getElementById("ingredientSearchSpinner")
        ? "ingredientSearchSpinner"
        : "nameSearchUpdateSpinner";
}