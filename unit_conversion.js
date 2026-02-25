const densities = {
    flour: 125,     
    sugar: 200,     
    butter: 227,    
    milk: 240,      
    other: 150      // default for unknown ingredients
};

const volumeUnits = {
    tsp: 1/48,
    tbsp: 1/16,
    c: 1,
    fl_oz: 1/8,
    pt: 2,
    qt: 4,
    gal: 16,
    ml: 1/236.588,
    l: 1000/236.588
};

const weightUnits = {
    g: 1,
    kg: 1000,
    oz: 28.3495,
    lb: 453.592
};


const countUnits = ['piece', 'package', 'packages'];

function convertCooking(value, fromUnit, toUnit, ingredient = 'other') {
    fromUnit = fromUnit.toLowerCase();
    toUnit = toUnit.toLowerCase();

    // If either unit is count-based, just pass through
    if (countUnits.includes(fromUnit) || countUnits.includes(toUnit)) {
        return value;
    }

    const density = densities[ingredient] || densities.other;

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

    // Cross-type conversions
    if (volumeUnits[fromUnit] && weightUnits[toUnit]) {
        const valueInCups = value * volumeUnits[fromUnit];
        const grams = valueInCups * density;
        return grams / weightUnits[toUnit];
    }

    if (weightUnits[fromUnit] && volumeUnits[toUnit]) {
        const grams = value * weightUnits[fromUnit];
        const cups = grams / density;
        return cups / volumeUnits[toUnit];
    }

    throw new Error(`Conversion from ${fromUnit} to ${toUnit} not supported.`);
}

// Example usage:
console.log(convertCooking(3, 'piece', 'piece'));      // 3
console.log(convertCooking(2, 'package', 'g'));        // 2 (pass-through)
console.log(convertCooking(1, 'c', 'g', 'flour'));   // 125
console.log(convertCooking(100, 'g', 'c', 'sugar')); // 0.5