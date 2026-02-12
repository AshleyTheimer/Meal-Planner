CREATE TABLE "MEAL_PLANS" (
  "PlanID"    SERIAL  PRIMARY KEY,
  "StartDate" DATE    NOT NULL,
  "EndDate"   DATE    NOT NULL,
  "Label"     TEXT    NOT NULL,
  constraint UniqueDates unique ("StartDate", "EndDate")
);

CREATE TYPE "Weekdays" AS ENUM('Sun', 'Mon', 'Tues', 'Wed', 'Thur', 'Fri', 'Sat');
CREATE TABLE "MEAL_DAYS" (
  "DayID"     SERIAL      PRIMARY KEY,
  "PlanID"    INTEGER     NOT NULL,
  "Weekday"   "Weekdays"  NOT NULL,
  FOREIGN KEY ("PlanID") REFERENCES "MEAL_PLANS"("PlanID")
);

CREATE TABLE "DIET_TYPES" (
  "DietID"    SERIAL    PRIMARY KEY ,
  "Name"      TEXT      UNIQUE NOT NULL
);

CREATE TABLE "DIETS_SERVINGS" (
  "PlanID"        INTEGER  NOT NULL,
  "DietID"        INTEGER  NOT NULL,
  "NumServings"   INTEGER  DEFAULT 0,
  FOREIGN KEY ("PlanID") REFERENCES "MEAL_PLANS"("PlanID"),
  FOREIGN KEY ("DietID") REFERENCES "DIET_TYPES"("DietID"),
  PRIMARY KEY ("PlanID", "DietID")
);

CREATE TYPE "MealTypes" AS ENUM('Breakfast', 'Lunch', 'Dinner', 'Dessert', 'Side');
CREATE TABLE "RECIPES" (
  "RecipeID"     SERIAL       PRIMARY KEY,
  "Name"         TEXT         NOT NULL UNIQUE,
  "Category"     "MealTypes"  NOT NULL,
  "BaseServings" INTEGER      NOT NULL,
  "Calories"     INTEGER      NOT NULL,
  "Protein"      INTEGER      NOT NULL,
  "Instructions" TEXT         NOT NULL
);
  
CREATE TYPE "MealTimes" AS ENUM('Breakfast', 'Lunch', 'Dinner');
CREATE TABLE "MEAL_ITEMS" (
  "MealItemID"       SERIAL      PRIMARY KEY,
  "DayID"            INTEGER     NOT NULL,
  "MealType"         "MealTimes" NOT NULL,
  "DietID"           INTEGER     NOT NULL,
  "RecipeID"         INTEGER     NOT NULL,
  FOREIGN KEY ("DayID") REFERENCES "MEAL_DAYS"("DayID"),
  FOREIGN KEY ("DietID") REFERENCES "DIET_TYPES"("DietID"),
  FOREIGN KEY ("RecipeID") REFERENCES "RECIPES"("RecipeID")
);

CREATE TYPE "Units" AS ENUM('Package', 'c', 'Tbsp', 'tsp', 'fl oz', 'pt', 'qt', 'gal', 'mL', 'L', 'g', 'lb', 'kg', 'oz', 'Piece', 'Pinch');
CREATE TABLE "INGREDIENTS" (
  "IngredientID"          SERIAL    PRIMARY KEY,
  "Name"                  TEXT      UNIQUE,
  "BaseUnit"              "Units"   NOT NULL,
  "NutritionBaseServing"  FLOAT     NOT NULL,
  "Calories"              FLOAT     NOT NULL,
  "Protein"               FLOAT     NOT NULL
);

CREATE TABLE "RECIPE_INGREDIENTS" (
  "RecipeIngredientID"  SERIAL   PRIMARY KEY,
  "RecipeID"            INTEGER  NOT NULL,
  "IngredientID"        INTEGER  NOT NULL,
  "BaseQtyNeed"         FLOAT    NOT NULL,
  "Unit"                "Units"  NOT NULL,
  "PrepAdvance"         INTEGER  NOT NULL,
  FOREIGN KEY ("RecipeID") REFERENCES "RECIPES"("RecipeID"),
  FOREIGN KEY ("IngredientID") REFERENCES "INGREDIENTS"("IngredientID")
);

CREATE TABLE "INVENTORY_ITEMS" (
  "ItemID"         SERIAL      PRIMARY KEY,
  "IngredientID"   INTEGER     NOT NULL,
  "OnHandQty"      FLOAT       NOT NULL,
  "Unit"           "Units"     NOT NULL,
  "MinQty"         INTEGER     NOT NULL,
  "LastUpdate"     DATE        NOT NULL DEFAULT CURRENT_DATE,
  FOREIGN KEY ("IngredientID") REFERENCES "INGREDIENTS"("IngredientID")
);

CREATE TABLE "ALLERGENS" (
  "IngredientID"  INTEGER   NOT NULL,
  "DietID"        INTEGER   NOT NULL,
  FOREIGN KEY ("IngredientID") REFERENCES "INGREDIENTS"("IngredientID"),
  FOREIGN KEY ("DietID") REFERENCES "DIET_TYPES"("DietID"),
  PRIMARY KEY ("IngredientID", "DietID")
);
