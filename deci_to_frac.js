function decimalToFraction(value, maxDenominator = 16) {
    if (!value) return "0";

    const whole = Math.floor(value);
    const decimal = value - whole;

    if (decimal < 0.01) return whole.toString();

    let bestNumerator = 0;
    let bestDenominator = 1;
    let smallestError = Infinity;

    for (let denominator = 1; denominator <= maxDenominator; denominator++) {
        const numerator = Math.round(decimal * denominator);
        const error = Math.abs(decimal - numerator / denominator);

        if (error < smallestError) {
            smallestError = error;
            bestNumerator = numerator;
            bestDenominator = denominator;
        }
    }

    if (bestNumerator === 0) return whole.toString();

    if (whole === 0) {
        return `${bestNumerator}/${bestDenominator}`;
    }

    return `${whole} ${bestNumerator}/${bestDenominator}`;
}

function parseFraction(value) {
    if (!value) return 0;

    value = value.trim();

    // If already a normal number
    if (!isNaN(value)) {
        return parseFloat(value);
    }

    // Handle mixed numbers (e.g. "1 1/2")
    if (value.includes(" ")) {
        const parts = value.split(" ");
        const whole = parseFloat(parts[0]);
        const fraction = parts[1];

        const [num, denom] = fraction.split("/").map(Number);
        return whole + (num / denom);
    }

    // Handle simple fractions (e.g. "3/4")
    if (value.includes("/")) {
        const [num, denom] = value.split("/").map(Number);
        return num / denom;
    }

    throw new Error("Invalid number format");
}