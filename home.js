async function loadToDoToday() {
  const today = new Date();
  today.setHours(0,0,0,0);

  const { data, error } = await supabase
    .from("SAVED_MEAL_PLANS")
    .select(`
      Date,
      RECIPES(
        Name,
        RECIPE_INGREDIENTS(
          INGREDIENTS(
            Name,
            PrepAdvance
          )
        )
      )
    `);

  if (error) {
    console.error(error);
    return;
  }

  processToDoData(data, today);
}

function processToDoData(data, today) {
  const pullsToday = [];

  data.forEach(entry => {
    const recipeDate = new Date(entry.Date);
    recipeDate.setHours(0,0,0,0);

    const recipe = entry.RECIPES;

    recipe?.RECIPE_INGREDIENTS?.forEach(ri => {
      const ingredient = ri.INGREDIENTS;
      const prepDays = ingredient?.PrepAdvance || 0;

      const pullDate = new Date(recipeDate);
      pullDate.setDate(pullDate.getDate() - prepDays);

      if (pullDate.getTime() === today.getTime()) {
        pullsToday.push({
          ingredient: ingredient.Name,
          recipe: recipe.Name
        });
      }
    });
	
	function getRecipesForToday(data, today) {
		return data.filter(entry => {
			const d = new Date(entry.Date);
			d.setHours(0,0,0,0);
			return d.getTime() === today.getTime();
		});
	}
	
	function renderTodayRecipes(entries) {
		const container = document.getElementById("todo-recipes-list");
		container.innerHTML = "";

		if (entries.length === 0) {
			container.innerHTML = "<div class='empty-message'>No recipes today</div>";
			return;
		}

		entries.forEach(entry => {
			const recipe = entry.RECIPES;

			const div = document.createElement("div");
			div.className = "todo-item clickable";
			div.textContent = recipe.Name;

			div.addEventListener("click", () => {
				window.location.href = `/recipes.html?recipe=${encodeURIComponent(recipe.Name)}`;
			});

			container.appendChild(div);
		});
	}
	
  });

  renderPulls(pullsToday);
}

function renderPulls(pulls) {
  const container = document.getElementById("todo-pull-list");
  container.innerHTML = "";

  if (pulls.length === 0) {
    container.innerHTML = "<div class='empty-message'>Nothing to pull today</div>";
    return;
  }

  pulls.forEach(item => {
    const div = document.createElement("div");
    div.className = "todo-item";
    div.textContent = `${item.ingredient} (for ${item.recipe})`;
    container.appendChild(div);
  });
}