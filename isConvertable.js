// ===============================
// Volume Conversion (in teaspoons)
// ===============================
const volumeConversion = {
    tsp: 1,
    tbsp: 3,
    fl_oz: 6,
    c: 48,
    pt: 96,
    qt: 192,
    gal: 768,
    mL: 0.202884,
    L: 202.884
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

// ===============================
// Unit order
// ===============================
const volumeOrder = ['gal','qt','pt','c','fl_oz','tbsp','tsp','mL','L'];
const weightOrder = ['lb','kg','oz','g'];

// ===============================
// Conversion helpers
// ===============================
function convertVolume(value, fromUnit, toUnit) {
    if (!volumeConversion[fromUnit] || !volumeConversion[toUnit]) return value;
    return (value * volumeConversion[fromUnit]) / volumeConversion[toUnit];
}

function convertWeight(value, fromUnit, toUnit) {
    if (!weightConversion[fromUnit] || !weightConversion[toUnit]) return value;
    return (value * weightConversion[fromUnit]) / weightConversion[toUnit];
}

// ===============================
// Fraction formatting
// ===============================
function toFractionString(value) {
    if (isNaN(value)) return "0";
    const whole = Math.floor(value);
    const decimal = value - whole;

    const rounded = roundToNiceFraction(value);
    const newWhole = Math.floor(rounded);
    const newDecimal = +(rounded - newWhole).toFixed(5);

    const fractionOptions = [
        { value: 0.25, label: "¼" },
        { value: 1/3, label: "⅓" },
        { value: 0.5, label: "½" },
        { value: 2/3, label: "⅔" },
        { value: 0.75, label: "¾" }
    ];

    let fracStr = "";

    for (let frac of fractionOptions) {
        if (Math.abs(newDecimal - frac.value) < 0.02) {
            fracStr = frac.label;
            break;
        }
    }

    if (newWhole === 0 && fracStr) return fracStr;
    if (!fracStr) return newWhole.toString();

    return `${newWhole} ${fracStr}`;
}

// ===============================
// Round to nice fractions
// ===============================
function roundToNiceFraction(value) {
    const whole = Math.floor(value);
    const decimal = value - whole;

    const allowedFractions = [
        0,
        1/4,
        1/3,
        1/2,
        2/3,
        3/4,
        1
    ];

    let closest = allowedFractions[0];
    let minDiff = Math.abs(decimal - closest);

    for (let frac of allowedFractions) {
        const diff = Math.abs(decimal - frac);
        if (diff < minDiff) {
            minDiff = diff;
            closest = frac;
        }
    }

    if (closest === 1) {
        return whole + 1;
    }

    return whole + closest;
}

function normalizeTablespoon(quantity, unit) {
    if (unit !== "tbsp") return { quantity, unit };

    const whole = Math.floor(quantity);
    const decimal = quantity - whole;

    // If it's 1/3 or 2/3 → convert remainder to tsp
    if (Math.abs(decimal - 1/3) < 0.02 || Math.abs(decimal - 2/3) < 0.02) {
        const tsp = decimal * 3; // 1 tbsp = 3 tsp

        return {
            quantity: `${whole} tbsp + ${toFractionString(tsp)} tsp`,
            unit: ""
        };
    }

    return { quantity: toFractionString(quantity), unit };
}

// ===============================
// Main conversion function
// ===============================
function isConvertable(quantity, unit) {
    quantity = parseQuantity(quantity);
    if (nonConvertible.includes(unit)) {
        return {
            quantity: toFractionString(quantity),
            unit
        };
    }

    unit = unit.toLowerCase();

    // =========================
    // Volume
    // =========================
    
    if (volumeConversion[unit]) {
        let qtyInTsp = convertVolume(quantity, unit, 'tsp');

        for (let targetUnit of volumeOrder) {
            if (targetUnit === 'fl_oz' && unit !== 'fl_oz') continue;

            let targetQty = convertVolume(qtyInTsp, 'tsp', targetUnit);

            if (targetQty >= 1) {

                // ✅ APPLY FIX HERE
                if (targetUnit === "tbsp") {
                    return normalizeTablespoon(targetQty, "tbsp");
                }

                return {
                    quantity: toFractionString(targetQty),
                    unit: targetUnit
                };
            }
        }

        return {
            quantity: toFractionString(qtyInTsp),
            unit: 'tsp'
        };
    }

    // =========================
    // Weight
    // =========================
    if (weightConversion[unit]) {
        let qtyInGrams = convertWeight(quantity, unit, 'g');

        for (let targetUnit of weightOrder) {
            let targetQty = convertWeight(qtyInGrams, 'g', targetUnit);

            if (targetQty >= 1) {
                let result = {
                    quantity: targetQty,
                    unit: targetUnit
                };

                if (targetUnit === "tbsp") {
                    return normalizeTablespoon(result.quantity, result.unit);
                }

                return {
                    quantity: toFractionString(result.quantity),
                    unit: result.unit
                };
            }
        }

        return {
            quantity: toFractionString(qtyInGrams),
            unit: 'g'
        };
    }

    return {
        quantity: toFractionString(quantity),
        unit
    };
}

function parseQuantity(input) {
    if (typeof input === "number") return input;

    if (!input) return 0;

    input = input.toString().trim();

    // Handle mixed number (e.g., "10 1/2")
    if (input.includes(" ")) {
        const [whole, fraction] = input.split(" ");
        return parseFloat(whole) + parseFraction(fraction);
    }

    // Handle fraction only (e.g., "1/2")
    if (input.includes("/")) {
        return parseFraction(input);
    }

    // Regular number
    return parseFloat(input);
}

function parseFraction(frac) {
    const [num, den] = frac.split("/").map(Number);
    if (!den) return 0;
    return num / den;
}


function convert(value, fromUnit, toUnit = null) {
    value = parseQuantity(value);
    fromUnit = fromUnit.toLowerCase();

    // -------------------------
    // Non-convertible units
    // -------------------------
    if (nonConvertible.includes(fromUnit)) {
        return {
            quantity: value,
            unit: fromUnit
        };
    }

    // =========================
    // VOLUME
    // =========================
    if (volumeConversion[fromUnit]) {
        let base = convertVolume(value, fromUnit, 'tsp');

        // -------------------------
        // Explicit conversion mode
        // -------------------------
        if (toUnit) {
            toUnit = toUnit.toLowerCase();

            if (!volumeConversion[toUnit]) {
                return { quantity: value, unit: fromUnit };
            }

            let result = convertVolume(base, 'tsp', toUnit);

            return {
                quantity: result,
                unit: toUnit
            };
        }

        // -------------------------
        // AUTO mode (your current logic)
        // -------------------------
        for (let unit of volumeOrder) {
            if (unit === 'fl_oz' && fromUnit !== 'fl_oz') continue;

            let qty = convertVolume(base, 'tsp', unit);
        }

        return {
            quantity: base,
            unit: 'tsp'
        };
    }

    // =========================
    // WEIGHT
    // =========================
    if (weightConversion[fromUnit]) {
        let base = convertWeight(value, fromUnit, 'g');

        // -------------------------
        // Explicit conversion mode
        // -------------------------
        if (toUnit) {
            toUnit = toUnit.toLowerCase();

            if (!weightConversion[toUnit]) {
                return { quantity: value, unit: fromUnit };
            }

            let result = convertWeight(base, 'g', toUnit);

            return {
                quantity: result,
                unit: toUnit
            };
        }

        // -------------------------
        // AUTO mode
        // -------------------------
        for (let unit of weightOrder) {
            let qty = convertWeight(base, 'g', unit);

            if (qty >= 1) {
                return {
                    quantity: qty,
                    unit
                };
            }
        }

        return {
            quantity: base,
            unit: 'g'
        };
    }

    // =========================
    // fallback
    // =========================
    return {
        quantity: value,
        unit: fromUnit
    };
}


// ===============================
// Examples
// ===============================
console.log(isConvertable(10.1538, 'lb')); 
// → "10 1/4 lb" (instead of ugly 10.1538)

console.log(isConvertable(2.4, 'tbsp'));   
// → "2 1/3 tbsp"

console.log(isConvertable(0.66, 'c'));     
// → "2/3 c"

console.log(isConvertable(1.2, 'Piece'));  
// → "1 1/4 Piece"