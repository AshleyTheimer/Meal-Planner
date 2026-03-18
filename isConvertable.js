const noConvertUnits = ["Package", "Piece", "Pinch"];

const volumeToTsp = {
    tsp: 1,
    Tbsp: 3,
    c: 48,
    fl_oz: 6,
    pt: 96,
    qt: 192,
    gal: 768,
    mL: 0.202884,
    L: 202.884
};

const weightToGrams = {
    g: 1,
    oz: 28.3495,
    lb: 453.592,
    kg: 1000
};

const allowedCupFractions = ["1/8","1/4","1/3","1/2","2/3","3/4"];

function keepAsCups(qty) {
    const whole = Math.floor(qty);
    const decimal = qty - whole;

    if (decimal === 0) return true;

    const fraction = decimalToFraction(decimal);
    return allowedCupFractions.includes(fraction);
}

// 🔥 NEW
function roundToNearestFraction(value, denominator = 8) {
    return Math.round(value * denominator) / denominator;
}

function isConvertable(qty, unit) {

    if (noConvertUnits.includes(unit)) {
        return { type: "simple", qty, unit };
    }

    if (unit === "c") {
        if (keepAsCups(qty)) {
            return { type: "simple", qty, unit };
        }
        return { type: "volume", ...convertVolume(qty, unit) };
    }

    if (volumeToTsp[unit]) {
        return { type: "volume", ...convertVolume(qty, unit) };
    }

    if (weightToGrams[unit]) {
        return { type: "weight", ...convertWeight(qty, unit) };
    }

    return { type: "simple", qty, unit };
}

// 🔧 UPDATED
function convertVolume(qty, unit) {

    let tspTotal = qty * volumeToTsp[unit];

    let cups = Math.floor(tspTotal / 48);
    tspTotal -= cups * 48;

    let tbsp = Math.floor(tspTotal / 3);
    tspTotal -= tbsp * 3;

    tspTotal = roundToNearestFraction(tspTotal, 8);

    return {
        cups,
        tbsp,
        tsp: tspTotal
    };
}

// (unchanged except return shape used)
function convertWeight(qty, unit) {

    let grams = qty * weightToGrams[unit];

    let pounds = Math.floor(grams / 453.592);
    grams -= pounds * 453.592;

    let ounces = Math.floor(grams / 28.3495);
    grams -= ounces * 28.3495;

    return {
        pounds,
        ounces,
        grams
    };
}

