//const noConvertUnits = ["Package", "Piece", "Pinch"];
//
//const volumeToTsp = {
//    tsp: 1,
//    Tbsp: 3,
//    c: 48,
//    fl_oz: 6,
//    pt: 96,
//    qt: 192,
//    gal: 768,
//    mL: 0.202884,
//    L: 202.884
//};
//
//const weightToGrams = {
//    g: 1,
//    oz: 28.3495,
//    lb: 453.592,
//    kg: 1000
//};
//
//const allowedCupFractions = ["1/8","1/4","1/3","1/2","2/3","3/4"];
//
//function keepAsCups(qty) {
//    const whole = Math.floor(qty);
//    const decimal = qty - whole;
//
//    if (decimal === 0) return true;
//
//    const fraction = decimalToFraction(decimal);
//    return allowedCupFractions.includes(fraction);
//}
//
//// 🔥 NEW
//function roundToNearestFraction(value, denominator = 8) {
//    return Math.round(value * denominator) / denominator;
//}
//
//function isConvertable1(qty, unit) {
//
//    if (noConvertUnits.includes(unit)) {
//        return { type: "simple", qty, unit };
//    }
//
//    if (unit === "c") {
//        if (keepAsCups(qty)) {
//            return { type: "simple", qty, unit };
//        }
//        return { type: "volume", ...convertVolume(qty, unit) };
//    }
//
//    if (volumeToTsp[unit]) {
//        return { type: "volume", ...convertVolume(qty, unit) };
//    }
//
//    if (weightToGrams[unit]) {
//        return { type: "weight", ...convertWeight(qty, unit) };
//    }
//
//    return { type: "simple", qty, unit };
//}
//
//// 🔧 UPDATED
//function convertVolume(qty, unit) {
//
//    let tspTotal = qty * volumeToTsp[unit];
//
//    let cups = Math.floor(tspTotal / 48);
//    tspTotal -= cups * 48;
//
//    let tbsp = Math.floor(tspTotal / 3);
//    tspTotal -= tbsp * 3;
//
//    tspTotal = roundToNearestFraction(tspTotal, 8);
//
//    return {
//        cups,
//        tbsp,
//        tsp: tspTotal
//    };
//}
//
//// (unchanged except return shape used)
//function convertWeight(qty, unit) {
//
//    let grams = qty * weightToGrams[unit];
//
//    let pounds = Math.floor(grams / 453.592);
//    grams -= pounds * 453.592;
//
//    let ounces = Math.floor(grams / 28.3495);
//    grams -= ounces * 28.3495;
//
//    return {
//        pounds,
//        ounces,
//        grams
//    };
//}
//
//
//
//
//
//
////------------------------------------------------------------------
//
//// Conversion factors for volume units in teaspoons
//const volumeConversion = {
//    tsp: 1,
//    tbsp: 3,      // 1 Tbsp = 3 tsp
//    fl_oz: 6,     // 1 fl oz = 6 tsp
//    c: 48,        // 1 cup = 48 tsp
//    pt: 96,       // 1 pint = 96 tsp
//    qt: 192,      // 1 quart = 192 tsp
//    gal: 768,     // 1 gallon = 768 tsp
//    mL: 0.202884, // 1 mL = ~0.203 tsp
//    L: 202.884    // 1 L = ~202.884 tsp
//};
//
//// Units that should not convert
//const nonConvertible = ['Package', 'Piece', 'Pinch'];
//
//// Ordered units from largest to smallest for volume
//const volumeOrder = ['gal', 'qt', 'pt', 'c', 'fl_oz', 'tbsp', 'tsp', 'mL', 'L'];
//
//// Converts a value from one unit to another (only for volume)
//function convertVolume(value, fromUnit, toUnit) {
//    if (!volumeConversion[fromUnit] || !volumeConversion[toUnit]) return value;
//    return (value * volumeConversion[fromUnit]) / volumeConversion[toUnit];
//}
//
//// Main function to scale to the simplest measurement
//function isConvertable2(quantity, unit) {
//    if (nonConvertible.includes(unit)) return { quantity, unit };
//
//    // Convert to teaspoons first
//    let qtyInTsp = convertVolume(quantity, unit.toLowerCase(), 'tsp');
//
//    // Pick the largest unit that fits evenly
//    const orderedUnits = ['gal','qt','pt','c','fl_oz','tbsp','tsp','mL','L'];
//    for (let targetUnit of orderedUnits) {
//        let targetQty = convertVolume(qtyInTsp, 'tsp', targetUnit);
//        if (targetQty >= 1) {
//            // Round to nearest 1/8 for fractions
//            const roundedQty = Math.round(targetQty * 8) / 8;
//            return { quantity: roundedQty, unit: targetUnit };
//        }
//    }
//
//    // If really small, just return in tsp
//    return { quantity: qtyInTsp, unit: 'tsp' };
//}
//
//// Example usage
//console.log(isConvertable(20, 'Tbsp')); // { quantity: 1.25, unit: 'c' } → 1 1/4 c
//console.log(isConvertable(0.1, 'c'));   // { quantity: 3, unit: 'tsp' }
//console.log(isConvertable(2, 'Piece')); // { quantity: 2, unit: 'Piece' }
//




// ===============================
// Volume Conversion (in teaspoons)
// ===============================
const volumeConversion = {
    tsp: 1,
    tbsp: 3,      // 1 Tbsp = 3 tsp
    fl_oz: 6,     // 1 fl oz = 6 tsp
    c: 48,        // 1 cup = 48 tsp
    pt: 96,       // 1 pint = 96 tsp
    qt: 192,      // 1 quart = 192 tsp
    gal: 768,     // 1 gallon = 768 tsp
    mL: 0.202884, // 1 mL = ~0.203 tsp
    L: 202.884    // 1 L = ~202.884 tsp
};

// ===============================
// Weight Conversion (in grams)
// ===============================
const weightConversion = {
    g: 1,
    kg: 1000,
    oz: 28.3495,
    lb: 453.592
};

// ===============================
// Non-convertible units
// ===============================
const nonConvertible = ['Package', 'Piece', 'Pinch', 'fl_oz'];

// Ordered units from largest to smallest for volume and weight
const volumeOrder = ['gal','qt','pt','c','fl_oz','tbsp','tsp','mL','L'];
const weightOrder = ['lb','kg','oz','g'];

// ===============================
// Helper to convert volume
// ===============================
function convertVolume(value, fromUnit, toUnit) {
    if (!volumeConversion[fromUnit] || !volumeConversion[toUnit]) return value;
    return (value * volumeConversion[fromUnit]) / volumeConversion[toUnit];
}

// ===============================
// Helper to convert weight
// ===============================
function convertWeight(value, fromUnit, toUnit) {
    if (!weightConversion[fromUnit] || !weightConversion[toUnit]) return value;
    return (value * weightConversion[fromUnit]) / weightConversion[toUnit];
}

// ===============================
// Main function to scale to simplest unit
// ===============================
function isConvertable(quantity, unit) {
    // Leave non-convertible units alone
    if (nonConvertible.includes(unit)) return { quantity, unit };

    unit = unit.toLowerCase();

    // Handle volume units
    if (volumeConversion[unit]) {
        let qtyInTsp = convertVolume(quantity, unit, 'tsp');

        for (let targetUnit of volumeOrder) {
            // Skip fl_oz unless the original unit is fl_oz
            if (targetUnit === 'fl_oz' && unit !== 'fl_oz') continue;
            let targetQty = convertVolume(qtyInTsp, 'tsp', targetUnit);
            if (targetQty >= 1) {
                const roundedQty = Math.round(targetQty * 4) / 4; // nearest 1/8
                return { quantity: roundedQty, unit: targetUnit };
            }
        }
        return { quantity: qtyInTsp, unit: 'tsp' };
    }

    // Handle weight units
    if (weightConversion[unit]) {
        let qtyInGrams = convertWeight(quantity, unit, 'g');

        for (let targetUnit of weightOrder) {
            let targetQty = convertWeight(qtyInGrams, 'g', targetUnit);
            if (targetQty >= 1) {
                const roundedQty = Math.round(targetQty * 100) / 100; // nearest 0.01
                return { quantity: roundedQty, unit: targetUnit };
            }
        }
        return { quantity: qtyInGrams, unit: 'g' };
    }

    // Unknown unit, return as-is
    return { quantity, unit };
}

// ===============================
// Examples
// ===============================
console.log(isConvertable(20, 'Tbsp'));  // { quantity: 1.25, unit: 'c' }
console.log(isConvertable(0.1, 'c'));    // { quantity: 3, unit: 'tsp' }
console.log(isConvertable(5000, 'g'));   // { quantity: 5, unit: 'kg' }
console.log(isConvertable(0.05, 'lb'));  // { quantity: 0.8, unit: 'oz' }
console.log(isConvertable(2, 'Piece'));  // { quantity: 2, unit: 'Piece' }