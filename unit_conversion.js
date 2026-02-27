
// ==============================
// Ingredient Densities (g per cup)
// Only used for volume ↔ weight conversions
// ==============================
const densities = {
    flour: 125,
    sugar: 200,
    butter: 227,
    milk: 240,
    rice: 185,
    broccoli: 91,
    chicken: 140,
    other: 150
};

// ==============================
// Volume Units (in cups)
// ==============================
const volumeUnits = {
    tsp: 1 / 48,
    tbsp: 1 / 16,
    c: 1,
    fl_oz: 1 / 8,
    pt: 2,
    qt: 4,
    gal: 16,
    ml: 1 / 236.588,
    l: 1000 / 236.588,
    pinch: (1 / 48) / 16
};

// ==============================
// Weight Units (in grams)
// ==============================
const weightUnits = {
    g: 1,
    kg: 1000,
    oz: 28.3495,
    lb: 453.592
};

// ==============================
// Count Units
// ==============================
const countUnits = ['piece', 'pieces', 'package', 'packages'];

// ==============================
// General Conversion Function
// ==============================
function convertCooking(value, fromUnit, toUnit, ingredient = 'other') {
    fromUnit = fromUnit.toLowerCase();
    toUnit = toUnit.toLowerCase();

    // Count units, pass-through
    if (countUnits.includes(fromUnit) || countUnits.includes(toUnit)) {
        return value;
    }

    const density = densities[ingredient.toLowerCase()] || densities.other;

    // Volume → Volume
    if (volumeUnits[fromUnit] && volumeUnits[toUnit]) {
        const valueInCups = value * volumeUnits[fromUnit];
        return valueInCups / volumeUnits[toUnit];
    }

    // Weight → Weight
    if (weightUnits[fromUnit] && weightUnits[toUnit]) {
        const valueInGrams = value * weightUnits[fromUnit];
        return valueInGrams / weightUnits[toUnit];
    }

    // Volume → Weight
    if (volumeUnits[fromUnit] && weightUnits[toUnit]) {
        const valueInCups = value * volumeUnits[fromUnit];
        const grams = valueInCups * density;
        return grams / weightUnits[toUnit];
    }

    // Weight → Volume
    if (weightUnits[fromUnit] && volumeUnits[toUnit]) {
        const grams = value * weightUnits[fromUnit];
        const cups = grams / density;
        return cups / volumeUnits[toUnit];
    }

    throw new Error(`Conversion from ${fromUnit} to ${toUnit} not supported.`);
}

// ==============================
// New Helper: Convert Quantity to Grams for Nutrition
// ==============================
function convertToGrams(value, unit, ingredient = 'other') {
    unit = unit.toLowerCase();

    // If already in grams
    if (unit === 'g') return value;
    if (unit === 'kg') return value * 1000;
    if (unit === 'oz') return value * 28.3495;
    if (unit === 'lb') return value * 453.592;

    // Volume units → grams using density
    if (volumeUnits[unit]) {
        const cups = value * volumeUnits[unit];
        const grams = cups * (densities[ingredient.toLowerCase()] || densities.other);
        return grams;
    }

    // Count units: cannot calculate nutrition automatically
    if (countUnits.includes(unit)) {
        return value; // pass-through (user must define nutrition manually)
    }

    throw new Error(`Cannot convert ${unit} of ${ingredient} to grams`);
}

// ==============================
// Example Usage
// ==============================
console.log(convertCooking(1, 'c', 'g', 'flour'));   // 125
console.log(convertCooking(100, 'g', 'c', 'sugar')); // 0.5

console.log(convertToGrams(3.5, 'oz', 'chicken'));  // 99.22 g
console.log(convertToGrams(2, 'lb', 'rice'));       // 907.18 g
console.log(convertToGrams(1, 'c', 'broccoli'));    // 91 g
