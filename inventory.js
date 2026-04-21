// inventory.js - Complete inventory management with dummy rows for empty categories

const form = document.getElementById("ingredientForm");

// Global table variable
let inventoryTable = null;
let hasUnsavedChanges = false;
let originalData = new Map(); // Store original data for comparison
let categoriesToDelete = [];  // each element: { name, location }
let decreasedItemIds = new Set();  // ItemIDs that were decreased in the last deduction
let tableReady = false;
let increasedItemIds = new Set();  // ItemIDs that were increased in the last addition

// -------------------------------------------------------------
// LOCALSTORAGE: Nested structure: location -> category -> ids[]
// Key: "inventoryRowOrder_v2"
// -------------------------------------------------------------
function getSavedRowOrder() {
    try {
        const saved = localStorage.getItem('inventoryRowOrder_v2');
        return saved ? JSON.parse(saved) : {};
    } catch {
        return {};
    }
}

function saveRowOrder(location, category, itemIdsInOrder) {
    const allOrders = getSavedRowOrder();
    if (!allOrders[location]) allOrders[location] = {};
    allOrders[location][category] = itemIdsInOrder;
    localStorage.setItem('inventoryRowOrder_v2', JSON.stringify(allOrders));
}

function initializeMissingOrders(displayData, location) {
    const savedOrder = getSavedRowOrder();
    const locationOrders = savedOrder[location] || {};
    const validIds = new Set(displayData.filter(item => !item.isDummy && item.id != null).map(item => item.id));

    // Clean up any saved IDs that no longer exist (for this location)
    for (const category in locationOrders) {
        locationOrders[category] = locationOrders[category].filter(id => validIds.has(id));
        if (locationOrders[category].length === 0) {
            delete locationOrders[category];
        }
    }

    // Initialize missing categories with current IDs
    const categories = {};
    displayData.filter(item => !item.isDummy && item.id != null).forEach(item => {
        if (!categories[item.category]) categories[item.category] = [];
        categories[item.category].push(item.id);
    });

    for (const [cat, ids] of Object.entries(categories)) {
        if (!locationOrders[cat] || locationOrders[cat].length === 0) {
            locationOrders[cat] = ids;
        }
    }

    savedOrder[location] = locationOrders;
    localStorage.setItem('inventoryRowOrder_v2', JSON.stringify(savedOrder));

    // --- Migration: if old flat format exists, convert it once ---
    try {
        const old = localStorage.getItem('inventoryRowOrder');
        if (old) {
            const oldOrders = JSON.parse(old);
            const newOrders = getSavedRowOrder();
            if (!newOrders[location]) newOrders[location] = {};
            for (const [cat, ids] of Object.entries(oldOrders)) {
                if (!newOrders[location][cat]) {
                    newOrders[location][cat] = ids;
                }
            }
            localStorage.setItem('inventoryRowOrder_v2', JSON.stringify(newOrders));
            localStorage.removeItem('inventoryRowOrder'); // clear old key after migration
        }
    } catch (e) { /* ignore */ }
}

function getStoredLocation() {
    const saved = sessionStorage.getItem('inventory_current_location');
    if (saved && ['Stock', 'Bakers', 'Cooler', 'Freezer', 'Miscellaneous'].includes(saved)) {
        sessionStorage.removeItem('inventory_current_location'); // clear after use
        return saved;
    }
    return 'Stock';
}

// Available units for dropdown
const AVAILABLE_UNITS = [
    "Package", "c", "Tbsp", "tsp", "fl_oz", "pt", "qt", "gal", 
    "mL", "L", "g", "lb", "kg", "oz", "piece", "pinch"
];

// Global ingredient list (all ingredients from INGREDIENTS table)
let allIngredients = [];

// Global category options for the current location
let currentCategoryOptions = [];

// Fetch categories for a given location and update the global list
async function loadCategoriesForLocation(location) {
    try {
        const { data, error } = await window.supabaseClient
            .from('INVENTORY_CATEGORIES')
            .select('Name')
            .eq('DefaultLocation', location)
            .order('Name');
        if (error) throw error;
        currentCategoryOptions = data.map(cat => cat.Name);
        // Ensure there's always at least "Uncategorized" as fallback
        if (!currentCategoryOptions.includes('Uncategorized')) {
            currentCategoryOptions.unshift('Uncategorized');
        }
    } catch (err) {
        console.error('Error loading categories:', err);
        currentCategoryOptions = ['Uncategorized'];
    }
}

// ===============================
// MODAL FOR ADDING NEW INGREDIENT
// ===============================

let ingredientModalCreated = false;

function createIngredientModal() {
    if (ingredientModalCreated) return;
    ingredientModalCreated = true;

    const modalHTML = `
        <div id="ingredientModal" class="modal" style="display: none;">
            <div class="modal-content">
                <span class="close-modal-btn" style="float:right; cursor:pointer; font-size:24px;">&times;</span>
                <h3>Add New Ingredient</h3>
                <form id="ingredientForm">
                    <input name="ingredientName" id="ingredientName" placeholder="Ingredient Name" required>
                    <button type="button" onclick="searchIngredient();">Search USDA for Nutrition</button>

                    <span id="nameSearchUpdateSpinner" style="display: none;">
                       <span class="spinner"></span> Searching...
                    </span>
                    <p id=nameSearchUpdate></p>
                    <div style="display:flex; gap: 10px;">
                        <button id="yesBtn" type="button">Yes</button>
                        <button id="noBtn" type="button" style="background-color:crimson">No</button>
                    </div>

                    <br>
                    <input type="number" class="amount-input" name="ingr_amount" step="any" placeholder="Amount" required style="width:80px">
                    <select name="ingr-measurement" required>
                        <option value="">Select Unit</option>
                        <option value="Package">Package</option>
                        <option value="c">Cups</option>
                        <option value="Tbsp">Tablespoons</option>
                        <option value="tsp">Teaspoons</option>
                        <option value="fl_oz">Fluid Ounces</option>
                        <option value="pt">Pints</option>
                        <option value="qt">Quarts</option>
                        <option value="gal">Gallons</option>
                        <option value="mL">Milliliters</option>
                        <option value="L">Liters</option>
                        <option value="g">Grams</option>
                        <option value="lb">Pounds</option>
                        <option value="kg">Kilograms</option>
                        <option value="oz">Ounces</option>
                        <option value="Piece">Piece</option>
                        <option value="Pinch">Pinch</option>
                    </select>
                    <input type="number" class="amount-input" name="calories" step="any" placeholder="Calories" required style="width:80px">
                    <input type="number" class="amount-input" name="protein" step="any" placeholder="Protein(g)" required style="width:95px">
                    <p>Not Compatible with These Diets:</p>
                    <input type="checkbox" id="bag" name="Allergen" value=2><label>Finger Food/Bag/Styro</label><br>
                    <input type="checkbox" id="vegan" name="Allergen" value=3><label>Vegan</label><br>
                    <input type="checkbox" id="vegetarian" name="Allergen" value=4><label>Vegetarian</label><br>
                    <input type="checkbox" id="noRedMeat" name="Allergen" value=5><label>No Red Meat</label><br>
                    <input type="checkbox" id="glutenFree" name="Allergen" value=6><label>Gluten Free</label><br>
                    <input type="checkbox" id="noTomato" name="Allergen" value=7><label>No Tomato</label><br>
                    <input type="checkbox" id="noNuts" name="Allergen" value=8><label>No Nuts</label><br>
                    <input type="checkbox" id="noFish" name="Allergen" value=9><label>No Fish</label><br>
                    <input type="checkbox" id="dairyFree" name="Allergen" value=10><label>Dairy Free</label><br>
                    <input type="checkbox" id="sugarFree" name="Allergen" value=11><label>Sugar Free</label><br>
                    <br><br>
                    <button type="submit">Submit</button>
                </form>
            </div>
        </div>
    `;
    document.body.insertAdjacentHTML('beforeend', modalHTML);

    // Add styles if missing
    if (!document.querySelector('#modalStyles')) {
        const style = document.createElement('style');
        style.id = 'modalStyles';
        style.textContent = `
            .modal { display: none; position: fixed; z-index: 1000; left: 0; top: 0; width: 100%; height: 100%; background-color: rgba(0,0,0,0.5); overflow-y: auto; }
            .modal-content { background: white; padding: 20px; width: 400px; margin: 10% auto; border-radius: 8px; max-height: 80vh; overflow-y: auto; position: relative; }
            .spinner { border: 3px solid #f3f3f3; border-top: 3px solid #333; border-radius: 50%; width: 12px; height: 12px; animation: spin 1s linear infinite; display: inline-block; }
            @keyframes spin { 100% { transform: rotate(360deg); } }
        `;
        document.head.appendChild(style);
    }

    // Attach form submit handler (once)
    const modalForm = document.getElementById('ingredientForm');
    if (modalForm) {
        modalForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            await saveNewIngredientFromModal();
        });
    }

    // Close modal when clicking X or outside
    const modal = document.getElementById('ingredientModal');
    const closeBtn = modal.querySelector('.close-modal-btn');
    closeBtn.onclick = () => closeIngredientModal();
    window.onclick = (e) => {
        if (e.target === modal) closeIngredientModal();
    };

    // Stub USDA search (optional)
    const searchBtn = document.getElementById('searchUsdaBtn');
    if (searchBtn) {
        searchBtn.onclick = () => alert('USDA search not implemented in inventory page yet.');
    }
}

function closeIngredientModal() {
    const modal = document.getElementById('ingredientModal');
    if (modal) modal.style.display = 'none';
}

function showAddIngredientModal() {
    return new Promise((resolve) => {
        createIngredientModal();
        const modal = document.getElementById('ingredientModal');
        const form = document.getElementById('ingredientForm');
        if (!modal || !form) {
            resolve(null);
            return;
        }
        window._ingredientModalResolve = resolve;
        form.reset();
        document.getElementById('nameSearchUpdate').innerHTML = '';
        modal.style.display = 'block';

        const closeBtn = modal.querySelector('.close-modal-btn');
        const closeHandler = () => {
            modal.style.display = 'none';
            if (window._ingredientModalResolve) {
                window._ingredientModalResolve(null);
                window._ingredientModalResolve = null;
            }
            closeBtn.removeEventListener('click', closeHandler);
            window.removeEventListener('click', outsideClickHandler);
        };
        closeBtn.addEventListener('click', closeHandler);

        const outsideClickHandler = (e) => {
            if (e.target === modal) {
                closeHandler();
            }
        };
        window.addEventListener('click', outsideClickHandler);
    });
}

async function saveNewIngredientFromModal() {
    const name = document.getElementById('ingredientName').value.trim();
    if (!name) {
        alert('Ingredient name is required');
        return;
    }

    const baseUnit = document.querySelector('#ingredientForm select[name="ingr-measurement"]').value;
    if (!baseUnit) {
        alert('Please select a unit (e.g., cups, grams, etc.)');
        return;
    }

    const nutritionBaseServing = parseFloat(document.querySelector('#ingredientForm input[name="ingr_amount"]').value) || 1;
    const calories = parseFloat(document.querySelector('#ingredientForm input[name="calories"]').value) || 0;
    const protein = parseFloat(document.querySelector('#ingredientForm input[name="protein"]').value) || 0;

    // Get selected diet restrictions (checkboxes)
    const dietRestrictions = [];
    document.querySelectorAll('#ingredientForm input[name="Allergen"]:checked').forEach(cb => {
        dietRestrictions.push(parseInt(cb.value));
    });

    try {
        // 1. Insert into INGREDIENTS
        const { data: ingredientData, error: ingredientError } = await window.supabaseClient
            .from('INGREDIENTS')
            .insert([{
                Name: name,
                BaseUnit: baseUnit,
                NutritionBaseServing: nutritionBaseServing,
                Calories: calories,
                Protein: protein
            }])
            .select()
            .single();

        if (ingredientError) throw ingredientError;
        const newIngredientId = ingredientData.IngredientID;

        // 2. Insert into ALLERGENS (junction table)
        if (dietRestrictions.length > 0) {
            const allergensInserts = dietRestrictions.map(dietId => ({
                IngredientID: newIngredientId,
                DietID: dietId
            }));
            const { error: allergensError } = await window.supabaseClient
                .from('ALLERGENS')
                .insert(allergensInserts);
            if (allergensError) console.warn('Failed to save diet restrictions:', allergensError);
        }

        // 3. Refresh global ingredient list (all ingredients)
        await loadAllIngredients();

        // 4. Close modal and resolve with new name
        closeIngredientModal();
        if (window._ingredientModalResolve) {
            window._ingredientModalResolve(name);
            window._ingredientModalResolve = null;
        }
    } catch (err) {
        console.error('Error adding ingredient:', err);
        alert('Failed to add ingredient: ' + err.message);
    }
}

// ===============================
// INGREDIENT LIST (ALL)
// ===============================

async function loadAllIngredients() {
    const { data, error } = await window.supabaseClient
        .from('INGREDIENTS')
        .select('IngredientID, Name')
        .order('Name');
    if (error) {
        console.error('Error loading ingredients:', error);
        return [];
    }
    allIngredients = data;
    window.allIngredients = data; // make available globally
    return data;
}

// ===============================
// HELPER FUNCTIONS
// ===============================

function calculateTotalQuantity(item) {
    return (Number(item.QtyInPkgs) || 0) * ((Number(item.NumUnits) || 0) * (Number(item.NumInUnit) || 0) + (Number(item.SurplusPkgs) || 0));
}

function storeOriginalData(data) {
    originalData.clear();
    data.forEach(item => {
        if (!item.isDummy && item.id) {
            originalData.set(item.id, {
                Name: (item.Name || '').trim(),
                category: (item.category || 'Uncategorized').trim(),
                UnitType: (item.UnitType || 'Package').trim(),
                NumUnits: Number(item.NumUnits) || 0,
                NumInUnit: Number(item.NumInUnit) || 0,
                SurplusPkgs: Number(item.SurplusPkgs) || 0,
                QtyInPkgs: Number(item.QtyInPkgs) || 0,
                MinQty: Number(item.MinQty) || 0,
                location: (item.location || 'Miscellaneous').trim()
            });
        }
    });
}

function checkForUnsavedChanges() {
    if (!inventoryTable || !tableReady) return false;
    const currentData = inventoryTable.getData().filter(item => !item.isDummy);
    
    if (originalData.size === 0) {
        storeOriginalData(currentData);
        return false;
    }
    
    const currentMap = new Map();
    for (const item of currentData) {
        if (item.id) currentMap.set(item.id, item);
    }
    
    for (const [id, original] of originalData) {
        if (!currentMap.has(id)) return true; // Deletion detected
    }
    
    for (const [id, item] of currentMap) {
        if (!originalData.has(id)) return true; // Addition detected
        
        const original = originalData.get(id);
        const normalized = {
            Name: (item.Name || '').trim(),
            category: (item.category || 'Uncategorized').trim(),
            UnitType: (item.UnitType || 'Package').trim(),
            NumUnits: Number(item.NumUnits) || 0,
            NumInUnit: Number(item.NumInUnit) || 0,
            SurplusPkgs: Number(item.SurplusPkgs) || 0,
            QtyInPkgs: Number(item.QtyInPkgs) || 0,
            MinQty: Number(item.MinQty) || 0,
            location: (item.location || 'Miscellaneous').trim() // <--- ADD THIS LINE
        };

        if (JSON.stringify(original) !== JSON.stringify(normalized)) {
            console.log('Content mismatch for', item.Name, 'Original:', original, 'Current:', normalized);
            return true;
        }
    }
    
    return false;
}

function markAsUnsaved() {
    hasUnsavedChanges = true;
    updateSaveButtonState();
}

function clearUnsavedChanges() {
    hasUnsavedChanges = false;
    updateSaveButtonState();
    if (inventoryTable) {
        const currentData = inventoryTable.getData().filter(item => !item.isDummy);
        storeOriginalData(currentData);
    }
}

function updateSaveButtonState() {
    const saveBtn = document.getElementById('save-inventory');
    if (saveBtn) {
        if (hasUnsavedChanges) {
            saveBtn.style.backgroundColor = '#ffc107';
            saveBtn.style.color = '#333';
            saveBtn.innerHTML = '💾 Save Changes *';
            saveBtn.style.fontWeight = 'bold';
        } else {
            saveBtn.style.backgroundColor = '#28a745';
            saveBtn.style.color = 'white';
            saveBtn.innerHTML = '💾 Save Changes';
            saveBtn.style.fontWeight = 'normal';
        }
    }
}

async function saveAllChanges() {
    if (!inventoryTable) {
        alert('Table not initialized');
        return;
    }
    if (!hasUnsavedChanges && !checkForUnsavedChanges()) {
        alert('No unsaved changes to save.');
        return;
    }
    const allCurrentData = inventoryTable.getData();
    const currentData = allCurrentData.filter(item => !item.isDummy);
    const changes = [];
    const errors = [];
    showSavingIndicator(true);
    try {
        const currentIds = new Set();
        for (const item of currentData) if (item.id) currentIds.add(item.id);
        // Process adds and updates
        for (const item of currentData) {
            const processedItem = {
                Name: item.Name ? item.Name.trim() : '',
                category: item.category || 'Uncategorized',
                location: item.location || 'Miscellaneous',
                UnitType: item.UnitType || "Package",
                NumUnits: Number(item.NumUnits) || 0,
                NumInUnit: Number(item.NumInUnit) || 0,
                SurplusPkgs: Number(item.SurplusPkgs) || 0,
                QtyInPkgs: Number(item.QtyInPkgs) || 0,
                MinQty: Number(item.MinQty) || 0
            };
            if (!item.id) {
                if (!processedItem.Name) {
                    errors.push(`✗ Cannot add item: Name is required`);
                    continue;
                }
                const result = await window.addInventoryItem(processedItem);
                if (result.success) {
                    changes.push(`✓ Added "${processedItem.Name}"`);
                    // Update the row with the new ID
                    const rows = inventoryTable.getRows();
                    for (let i = 0; i < rows.length; i++) {
                        const rowData = rows[i].getData();
                        if (rowData === item || (rowData.Name === item.Name && !rowData.id)) {
                            rows[i].update({ id: result.data.ItemID });
                            item.id = result.data.ItemID;
                            break;
                        }
                    }
                    // Update localStorage with new ID (per location)
                    const saved = getSavedRowOrder();
                    const locOrders = saved[processedItem.location] || {};
                    const catOrder = locOrders[processedItem.category] || [];
                    catOrder.push(result.data.ItemID);
                    saveRowOrder(processedItem.location, processedItem.category, catOrder);
                } else {
                    errors.push(`✗ Failed to add "${processedItem.Name}": ${result.error}`);
                }
            } else {
                const original = originalData.get(item.id);
                if (original) {
                    const hasChanges = (original.Name !== processedItem.Name ||
                        original.category !== processedItem.category ||
                        original.UnitType !== processedItem.UnitType ||
                        original.NumUnits !== processedItem.NumUnits ||
                        original.NumInUnit !== processedItem.NumInUnit ||
                        original.SurplusPkgs !== processedItem.SurplusPkgs ||
                        original.QtyInPkgs !== processedItem.QtyInPkgs ||
                        original.MinQty !== processedItem.MinQty);
                    if (hasChanges) {
                        const result = await window.updateInventoryItem(item.id, processedItem);
                        if (result.success) {
                            changes.push(`✓ Updated "${processedItem.Name}"`);
                        } else {
                            errors.push(`✗ Failed to update "${processedItem.Name}": ${result.error}`);
                        }
                    }
                }
            }
        }
        // Process deletions
        for (const [id, original] of originalData) {
            if (!currentIds.has(id)) {
                const result = await window.deleteInventoryItem(id);
                if (result.success) {
                    changes.push(`✓ Deleted "${original.Name}"`);
                    
                    // --- Remove deleted ID from localStorage order (per location) ---
                    const saved = getSavedRowOrder();
                    const locOrders = saved[original.location] || {};
                    const catOrder = locOrders[original.category] || [];
                    const updatedOrder = catOrder.filter(itemId => itemId !== id);
                    if (updatedOrder.length !== catOrder.length) {
                        locOrders[original.category] = updatedOrder;
                        saved[original.location] = locOrders;
                        localStorage.setItem('inventoryRowOrder_v2', JSON.stringify(saved));
                    }
                } else {
                    errors.push(`✗ Failed to delete "${original.Name}": ${result.error}`);
                }
            }
        }
        // Delete categories marked for removal
        for (const cat of categoriesToDelete) {
            const { data: category } = await window.supabaseClient
                .from('INVENTORY_CATEGORIES')
                .select('CatID')
                .eq('Name', cat.name)
                .eq('DefaultLocation', cat.location)
                .single();
            if (category) {
                const { count, error: countError } = await window.supabaseClient
                    .from('INVENTORY_ITEMS')
                    .select('*', { count: 'exact', head: true })
                    .eq('CatID', category.CatID);
                if (!countError && count === 0) {
                    const { error: deleteError } = await window.supabaseClient
                        .from('INVENTORY_CATEGORIES')
                        .delete()
                        .eq('CatID', category.CatID);
                    if (!deleteError) {
                        changes.push(`✓ Removed category "${cat.name}" at "${cat.location}"`);
                        // Remove the category key from localStorage for this location
                        const saved = getSavedRowOrder();
                        if (saved[cat.location]) {
                            delete saved[cat.location][cat.name];
                            if (Object.keys(saved[cat.location]).length === 0) {
                                delete saved[cat.location];
                            }
                            localStorage.setItem('inventoryRowOrder_v2', JSON.stringify(saved));
                        }
                    } else {
                        errors.push(`✗ Failed to remove category "${cat.name}": ${deleteError.message}`);
                    }
                }
            }
        }
        categoriesToDelete = [];
        showSaveResults(changes, errors);
        const refreshedData = await window.fetchInventoryItems();
        let filteredData = refreshedData.filter(item => item.location === window.currentLocation);
        const displayData = await getDataWithDummyRows(filteredData, window.currentLocation);
        if (inventoryTable) {
            inventoryTable.setData(displayData);
            setTimeout(() => {
                enableCustomDragAndDrop();
                attachGroupButtonListeners();
				storeOriginalData(displayData.filter(item => !item.isDummy));
				clearUnsavedChanges();
            }, 100);
        }
    } catch (error) {
        console.error('Error saving changes:', error);
        alert('Error saving changes: ' + error.message);
    } finally {
        showSavingIndicator(false);
    }
}

let savingTimeout = null;
function showSavingIndicator(show) {
    const saveBtn = document.getElementById('save-inventory');
    if (saveBtn) {
        if (show) {
            const originalText = saveBtn.innerHTML;
            saveBtn.setAttribute('data-original-text', originalText);
            saveBtn.innerHTML = '⏳ Saving...';
            saveBtn.disabled = true;
            saveBtn.style.opacity = '0.7';
        } else {
            const originalText = saveBtn.getAttribute('data-original-text') || '💾 Save Changes';
            saveBtn.innerHTML = originalText;
            saveBtn.disabled = false;
            saveBtn.style.opacity = '1';
            updateSaveButtonState();
        }
    }
}

function showSaveResults(changes, errors) {
    const modalContent = `
        <div style="padding: 10px;">
            <h3>Save Results</h3>
            <div style="margin: 15px 0;">
                <h4 style="color: #28a745;">Successful Operations (${changes.length})</h4>
                <div style="max-height: 200px; overflow-y: auto; background: #f8f9fa; padding: 10px; border-radius: 4px;">
                    ${changes.length > 0 ? changes.join('<br>') : '<em>No changes saved</em>'}
                </div>
            </div>
            ${errors.length > 0 ? `
            <div style="margin: 15px 0;">
                <h4 style="color: #dc3545;">Errors (${errors.length})</h4>
                <div style="max-height: 200px; overflow-y: auto; background: #f8f9fa; padding: 10px; border-radius: 4px; color: #dc3545;">
                    ${errors.join('<br>')}
                </div>
                <p style="margin-top: 10px; font-size: 12px; color: #666;">Please fix the errors and try saving again.</p>
            </div>
            ` : ''}
            <div style="margin-top: 20px; text-align: center;">
                <button id="close-save-results" style="padding: 8px 20px; background-color: #007bff; color: white; border: none; border-radius: 4px; cursor: pointer;">Close</button>
            </div>
        </div>
    `;
    showModal('Save Results', modalContent);
    document.getElementById('close-save-results').addEventListener('click', closeModal);
}

function setupBeforeUnloadWarning() {
    window.addEventListener('beforeunload', function(e) {
        if (hasUnsavedChanges || checkForUnsavedChanges()) {
            e.preventDefault();
            e.returnValue = 'You have unsaved changes. Are you sure you want to leave?';
            return 'You have unsaved changes. Are you sure you want to leave?';
        }
    });
    document.addEventListener('click', function(e) {
        const link = e.target.closest('a');
        if (link && link.href && !link.href.startsWith('javascript:')) {
            if (hasUnsavedChanges || checkForUnsavedChanges()) {
                e.preventDefault();
                showUnsavedChangesModal(link.href);
            }
        }
    });
}

function showUnsavedChangesModal(targetUrl) {
    const modalContent = `
        <div style="padding: 10px;">
            <h3>Unsaved Changes</h3>
            <p style="margin: 15px 0;">You have unsaved changes to your inventory. What would you like to do?</p>
            <div style="display: flex; gap: 10px; justify-content: center; margin-top: 20px;">
                <button id="save-and-leave" style="padding: 8px 16px; background-color: #28a745; color: white; border: none; border-radius: 4px; cursor: pointer;">Save and Leave</button>
                <button id="leave-without-saving" style="padding: 8px 16px; background-color: #dc3545; color: white; border: none; border-radius: 4px; cursor: pointer;">Leave Without Saving</button>
                <button id="stay-on-page" style="padding: 8px 16px; background-color: #6c757d; color: white; border: none; border-radius: 4px; cursor: pointer;">Stay on Page</button>
            </div>
        </div>
    `;
    showModal('Unsaved Changes', modalContent);
    document.getElementById('save-and-leave').addEventListener('click', async () => {
        closeModal();
        showSavingIndicator(true);
        await saveAllChanges();
        showSavingIndicator(false);
        window.location.href = targetUrl;
    });
    document.getElementById('leave-without-saving').addEventListener('click', () => {
        closeModal();
        clearUnsavedChanges();
        window.location.href = targetUrl;
    });
    document.getElementById('stay-on-page').addEventListener('click', () => {
        closeModal();
    });
}

async function deleteRowWithConfirm(row, rowData) {
    const confirmDelete = confirm(`Are you sure you want to delete "${rowData.Name}"?`);
    if (!confirmDelete) return;
    row.delete();
    markAsUnsaved();
    setTimeout(() => attachGroupButtonListeners(), 100);
}

// ===============================
// INGREDIENT EDITOR (with dropdown)
// ===============================

let isCommitting = false;

function ingredientEditor(cell, onRendered, success, cancel) {
    const currentValue = cell.getValue() || "";
    const input = document.createElement("input");
    input.type = "text";
    input.placeholder = "Ingredient name";
    input.value = currentValue;
    input.style.width = "100%";
    input.style.boxSizing = "border-box";

    const suggestions = document.createElement("div");
    suggestions.style.position = "absolute";
    suggestions.style.background = "white";
    suggestions.style.border = "1px solid #ccc";
    suggestions.style.maxHeight = "150px";
    suggestions.style.overflowY = "auto";
    suggestions.style.zIndex = 9999;
    suggestions.style.display = "none";
    document.body.appendChild(suggestions);

    function positionSuggestions() {
        const rect = input.getBoundingClientRect();
        suggestions.style.top = rect.bottom + window.scrollY + "px";
        suggestions.style.left = rect.left + window.scrollX + "px";
        suggestions.style.width = rect.width + "px";
    }

    onRendered(() => {
        input.focus();
        input.setSelectionRange(input.value.length, input.value.length);
        positionSuggestions();
		updateSuggestions(input.value);
    });

    function isIngredientModalOpen() {
        const modal = document.getElementById("ingredientModal");
        return modal && window.getComputedStyle(modal).display !== "none";
    }

    async function updateSuggestions(query) {
		 if (!allIngredients || allIngredients.length === 0) {
        await loadAllIngredients();
    }
        suggestions.innerHTML = "";
        if (!query) {
            suggestions.style.display = "none";
            return;
        }
        const matches = (allIngredients || [])
            .filter(i => i.Name && i.Name.toLowerCase().includes(query.toLowerCase()))
            .sort((a, b) => {
                const aStarts = a.Name.toLowerCase().startsWith(query.toLowerCase());
                const bStarts = b.Name.toLowerCase().startsWith(query.toLowerCase());
                if (aStarts && !bStarts) return -1;
                if (!aStarts && bStarts) return 1;
                return a.Name.localeCompare(b.Name);
            })
            .slice(0, 6);
        matches.forEach(match => {
            const option = document.createElement("div");
            option.textContent = match.Name;
            option.style.padding = "4px 8px";
            option.style.cursor = "pointer";
            option.addEventListener("mouseenter", () => option.style.background = "#f0f0f0");
            option.addEventListener("mouseleave", () => option.style.background = "white");
            option.addEventListener("mousedown", (e) => {
                e.preventDefault();
                isCommitting = true;
                input.value = match.Name;
                suggestions.style.display = "none";
                success(match.Name.trim());
                setTimeout(() => { isCommitting = false; }, 100);
            });
            suggestions.appendChild(option);
        });
        const addOption = document.createElement("div");
        addOption.textContent = "Add New Ingredient...";
        addOption.style.padding = "4px 8px";
        addOption.style.cursor = "pointer";
        addOption.style.fontStyle = "italic";
        addOption.addEventListener("mouseenter", () => addOption.style.background = "#f0f0f0");
        addOption.addEventListener("mouseleave", () => addOption.style.background = "white");
        addOption.addEventListener("mousedown", async (e) => {
            e.preventDefault();
            suggestions.style.display = "none";
            const newName = await showAddIngredientModal();
            if (newName) {
                await loadAllIngredients();
                input.value = newName;
                isCommitting = true;
                success(newName.trim());
                setTimeout(() => { isCommitting = false; }, 100);
            } else {
                cancel();
            }
        });
        suggestions.appendChild(addOption);
        positionSuggestions();
        suggestions.style.display = "block";
    }

    input.addEventListener("input", () => updateSuggestions(input.value));
    input.addEventListener("blur", () => {
        if (isIngredientModalOpen()) return;
        if (isCommitting) return;
        setTimeout(() => suggestions.style.display = "none", 200);
        const value = input.value.trim();
        if (!value) {
            cancel();
            return;
        }
        const existing = allIngredients.find(i => i.Name.toLowerCase() === value.toLowerCase());
        if (existing) {
            success(value);
        } else {
            alert(`"${value}" is not a known ingredient. Please select from the list or use "Add New Ingredient".`);
            cancel();
        }
    });

    // Cleanup when editor is destroyed
    onRendered(() => {
        const row = cell.getRow();
        if (row && row._row) {
            const oldDestroy = row._row.destroy;
            row._row.destroy = function() {
                if (suggestions && suggestions.parentNode) suggestions.remove();
                if (oldDestroy) oldDestroy.apply(this, arguments);
            };
        }
    });

    return input;
}

// ===============================
// CATEGORY & TABLE MANAGEMENT
// ===============================

async function addItemToCategory(category) {
    if (!inventoryTable) return;
    if (allIngredients.length === 0) await loadAllIngredients();
    const currentLocation = window.currentLocation;
    const rows = inventoryTable.getRows();
    for (let i = 0; i < rows.length; i++) {
        const rowData = rows[i].getData();
        if (rowData.isDummy && rowData.category === category && rowData.location === currentLocation) {
            rows[i].delete();
            break;
        }
    }
    const newRow = await inventoryTable.addRow({
        Name: '',
        category: category,
        location: currentLocation,
        UnitType: "oz",
        FullContainers: 0,
        NumInUnit: 1,
        SurplusPkgs: 0,
        QtyInPkgs: 0,
        MinQty: 0,
        id: null,
        isDummy: false
    });
    markAsUnsaved();
    setTimeout(() => attachGroupButtonListeners(), 100);
    const allRows = inventoryTable.getRows();
    let firstRealRowIndex = -1;
    for (let i = 0; i < allRows.length; i++) {
        const data = allRows[i].getData();
        if (!data.isDummy && data.category === category && data.location === currentLocation) {
            firstRealRowIndex = i;
            break;
        }
    }
    if (firstRealRowIndex !== -1) {
       const targetRow = allRows[firstRealRowIndex];
        if (targetRow && targetRow.getElement()) {
            newRow.move(firstRealRowIndex);
        }
    }
    setTimeout(() => {
        newRow.scrollTo();
        const nameCell = newRow.getCell('Name');
        if (nameCell) nameCell.edit();
    }, 300); // Increased delay to ensure row is in DOM
}

async function addNewCategory() {
    const categoryName = prompt('Enter new category name:');
    if (!categoryName || categoryName.trim() === '') return;
    const location = window.currentLocation;
    const trimmedName = categoryName.trim();
    try {
        const { data: existingCategory } = await window.supabaseClient
            .from('INVENTORY_CATEGORIES')
            .select('CatID')
            .eq('Name', trimmedName)
            .eq('DefaultLocation', location)
            .single();
        if (existingCategory) {
            alert(`Category "${trimmedName}" already exists here.`);
            return;
        }
        const { data: newCategory, error } = await window.supabaseClient
            .from('INVENTORY_CATEGORIES')
            .insert([{ Name: trimmedName, DefaultLocation: location }])
            .select()
            .single();
        if (error) throw error;
        await loadCategoriesForLocation(window.currentLocation);
        alert(`Category "${trimmedName}" created in ${location}!`);
        if (hasUnsavedChanges || checkForUnsavedChanges()) {
            const choice = confirm("You have unsaved changes.\n\nPress OK to save and refresh.\nPress Cancel to refresh without saving.");
            if (choice) await saveAllChanges();
        }
        await refreshInventory();
        const addItem = confirm(`Would you like to add an item to "${trimmedName}"?`);
        if (addItem) addItemToCategory(trimmedName);
    } catch (error) {
        console.error('Error in addNewCategory:', error);
        alert('Failed to create category: ' + error.message);
    }
}

function attachGroupButtonListeners() {
    document.querySelectorAll('.add-item-in-group').forEach(btn => {
        btn.onclick = (e) => {
            e.stopPropagation();
            addItemToCategory(btn.getAttribute('data-category'));
        };
    });
    document.querySelectorAll('.delete-category-btn').forEach(btn => {
        btn.onclick = (e) => {
            e.stopPropagation();
            deleteCategoryWithConfirm(btn.getAttribute('data-category'));
        };
    });
}

async function deleteCategoryWithConfirm(category) {
    const rows = inventoryTable.getRows().filter(row => row.getData().category === category);
    const realItems = rows.filter(row => !row.getData().isDummy);
    const message = realItems.length > 0 
        ? `Are you sure? This will delete the category "${category}" and all ${realItems.length} items inside it.`
        : `Delete the empty category "${category}"?`;
    if (confirm(message)) {
        categoriesToDelete.push({ name: category, location: window.currentLocation });
        rows.forEach(row => row.delete());
        markAsUnsaved();
        setTimeout(() => attachGroupButtonListeners(), 100);
    }
}

async function refreshInventory() {
    if (hasUnsavedChanges || checkForUnsavedChanges()) {
        const confirmRefresh = confirm('You have unsaved changes. Refreshing will lose them. Continue?');
        if (!confirmRefresh) return;
    }
    try {
        const newData = await window.fetchInventoryItems();
        if (inventoryTable && newData) {
            let filteredData = newData.filter(item => item.location === window.currentLocation);
            const displayData = await getDataWithDummyRows(filteredData, window.currentLocation);
            inventoryTable.setData(displayData);
            storeOriginalData(displayData.filter(item => !item.isDummy));
            clearUnsavedChanges();
            setTimeout(() => {
                attachGroupButtonListeners();
                enableCustomDragAndDrop();
            }, 100);
        }
    } catch (error) {
        console.error('Error refreshing inventory:', error);
        alert('Failed to refresh inventory: ' + error.message);
    }
}

async function getDataWithDummyRows(realItems, location) {
    if (!window.supabaseClient) {
        console.warn('Supabase client not ready, skipping dummy rows');
        return realItems;
    }
    try {
        const { data: categories, error } = await window.supabaseClient
            .from('INVENTORY_CATEGORIES')
            .select('Name, DefaultLocation')
            .order('Name');
        if (error) {
            console.error('Error fetching categories:', error);
            return realItems;
        }
        const categoriesWithItems = new Set();
        realItems.forEach(item => {
            if (item.category && item.location === location) categoriesWithItems.add(item.category);
        });
        const dummyRows = [];
        categories.forEach(cat => {
            if (cat.DefaultLocation === location && !categoriesWithItems.has(cat.Name)) {
                dummyRows.push({
                    id: null,
                    isDummy: true,
                    Name: `[Empty] - Click "Add Item" to add items to ${cat.Name}`,
                    category: cat.Name,
                    location: location,
                    UnitType: '',
                    NumUnits: 0,
                    NumInUnit: 0,
                    SurplusPkgs: 0,
                    QtyInPkgs: 0,
                    MinQty: 0,
                    editable: false
                });
            }
        });
        return [...realItems, ...dummyRows];
    } catch (err) {
        console.error('Error in getDataWithDummyRows:', err);
        return realItems;
    }
}

// Helper functions to determine if weekly tasks should be shown
function shouldShowInventoryDeduction() {
  const lastDateStr = window.getLastInventoryDeductionDate();
  if (!lastDateStr) return true;

  const lastDate = new Date(lastDateStr);
  lastDate.setHours(0, 0, 0, 0);

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  // Get Monday of current week
  const dayOfWeek = today.getDay();
  const daysToMonday = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
  const currentMonday = new Date(today);
  currentMonday.setDate(today.getDate() - daysToMonday);

  // Get Monday of last deduction's week
  const lastDayOfWeek = lastDate.getDay();
  const lastDaysToMonday = lastDayOfWeek === 0 ? 6 : lastDayOfWeek - 1;
  const lastMonday = new Date(lastDate);
  lastMonday.setDate(lastDate.getDate() - lastDaysToMonday);

  return lastMonday < currentMonday;
}

function shouldShowGroceryAddition() {
  const lastDateStr = window.getLastInventoryAdditionDate();
  if (!lastDateStr) return true;

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  // Find the most recent Monday
  const dayOfWeek = today.getDay();
  const daysSinceMonday = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
  const lastMonday = new Date(today);
  lastMonday.setDate(today.getDate() - daysSinceMonday);

  const lastDate = new Date(lastDateStr);
  lastDate.setHours(0, 0, 0, 0);
  return lastDate < lastMonday;
}

function addInventoryToolbar() {
    if (document.querySelector('.inventory-toolbar')) return;
    const toolbar = document.createElement('div');
    toolbar.className = 'inventory-toolbar';
    toolbar.style.marginBottom = '10px';
    toolbar.style.padding = '10px';
    toolbar.style.backgroundColor = '#f5f5f5';
    toolbar.style.borderRadius = '5px';
    toolbar.style.display = 'flex';
    toolbar.style.gap = '10px';
    toolbar.style.flexWrap = 'wrap';
    toolbar.style.alignItems = 'center';
    toolbar.innerHTML = `
        <button id="save-inventory" class="btn btn-success" style="padding: 8px 16px; cursor: pointer; background-color: #28a745; color: white; border: none; border-radius: 4px; font-weight: bold;">💾 Save Changes</button>
        <button id="add-category" class="btn btn-primary" style="padding: 8px 16px; cursor: pointer; background: #007bff; color: white; border: none; border-radius: 4px; font-weight: bold;">📁 Add New Category</button>
        <button id="refresh-inventory" class="btn btn-secondary" style="padding: 8px 16px; cursor: pointer; background: #6c757d; color: white; border: none; border-radius: 4px;">🔄 Refresh</button>
        <button id="check-low-inventory" class="btn btn-warning" style="padding: 8px 16px; cursor: pointer; background: #ffc107; color: #333; border: none; border-radius: 4px;">⚠️ Check Low Stock</button>
        <button id="print-table" class="btn btn-secondary" style="padding: 8px 16px; cursor: pointer; background: #17a2b8; color: white; border: none; border-radius: 4px;">🖨️ Print</button>
        <button id="consume-inventory" class="btn btn-warning" style="padding: 8px 16px; cursor: pointer; background: #d9534f; color: white; border: none; border-radius: 4px;">📦 Consume This Week's Ingredients</button>
		<button id="add-groceries" class="btn btn-success" style="padding: 8px 16px; cursor: pointer; background: #28a745; color: white; border: none; border-radius: 4px;">🛒 Add This Week's Groceries</button>
        <span id="last-updated" style="margin-left: auto; font-size: 12px; color: #666;"></span>
    `;
	// Wait a tick for DOM to update
	setTimeout(async () => {
	  const consumeBtn = document.getElementById('consume-inventory');
	  const addBtn = document.getElementById('add-groceries');
	  
	  if (consumeBtn) {
		const showDeduction = shouldShowInventoryDeduction();
		consumeBtn.style.display = showDeduction ? 'inline-block' : 'none';
	  }
	  
	  if (addBtn) {
		const showAddition = shouldShowGroceryAddition();
		addBtn.style.display = showAddition ? 'inline-block' : 'none';
	  }
	}, 0);

    const tableContainer = document.querySelector('#example-table');
    if (tableContainer && tableContainer.parentNode) {
        tableContainer.parentNode.insertBefore(toolbar, tableContainer);
    } else {
        console.error('Table container not found');
        return;
    }
    
    const locationBar = document.createElement('div');
    locationBar.className = 'inventory-location-bar';
    locationBar.style.marginBottom = '10px';
    locationBar.style.padding = '5px';
    locationBar.style.borderBottom = '1px solid #ddd';
    locationBar.style.display = 'flex';
    locationBar.style.gap = '10px';
    const locations = ['Stock', 'Bakers', 'Cooler', 'Freezer', 'Miscellaneous'];
    locations.forEach(loc => {
        const tab = document.createElement('button');
        tab.textContent = loc;
        tab.className = 'location-tab';
        tab.style.padding = '8px 16px';
        tab.style.cursor = 'pointer';
        // Initially set neutral style (will be updated by highlight function)
        tab.style.backgroundColor = '#f0f0f0';
        tab.style.color = '#333';
        tab.style.border = 'none';
        tab.style.borderRadius = '4px';
        tab.style.transition = 'all 0.2s';
        tab.addEventListener('click', () => switchLocation(loc, tab));
        locationBar.appendChild(tab);
    });
    
    // Disable all tabs initially
    enableLocationTabs(false);
    if (tableContainer && tableContainer.parentNode) {
        tableContainer.parentNode.insertBefore(locationBar, tableContainer);
    }
    
    // IMPORTANT: Do NOT overwrite window.currentLocation!
    // It already contains the restored or default location.
    // Instead, update the button state and tab highlighting using the current value.
    updateAddCategoryButtonState(window.currentLocation);
    
    // Highlight the active tab based on the current location
    const activeTab = Array.from(document.querySelectorAll('.location-tab')).find(
        tab => tab.textContent === window.currentLocation
    );
    if (activeTab) {
        activeTab.style.backgroundColor = '#007bff';
        activeTab.style.color = 'white';
    }
    
    // Attach event listeners
    const saveBtn = document.getElementById('save-inventory');
    if (saveBtn) saveBtn.addEventListener('click', saveAllChanges);
    
    const addCategoryBtn = document.getElementById('add-category');
    if (addCategoryBtn) {
        addCategoryBtn.addEventListener('click', addNewCategory);
        addCategoryBtn.disabled = true;
        addCategoryBtn.style.backgroundColor = '#007bff';
        addCategoryBtn.style.cursor = 'pointer';
        addCategoryBtn.title = 'Add a new category';
    }
    
    const refreshBtn = document.getElementById('refresh-inventory');
    if (refreshBtn) {
        refreshBtn.addEventListener('click', () => {
            if (hasUnsavedChanges || checkForUnsavedChanges()) {
                if (confirm('You have unsaved changes. Reloading will lose them. Continue?')) {
                    sessionStorage.setItem('inventory_current_location', window.currentLocation);
                    location.reload();
                }
            } else {
                sessionStorage.setItem('inventory_current_location', window.currentLocation);
                location.reload();
            }
        });
    }
    
    const exportBtn = document.getElementById('export-inventory');
    if (exportBtn && window.exportInventoryToCSV) {
        exportBtn.addEventListener('click', async () => { await window.exportInventoryToCSV(); });
    }
    
    const checkLowBtn = document.getElementById('check-low-inventory');
    if (checkLowBtn && window.checkLowInventory) {
        checkLowBtn.addEventListener('click', async () => {
            const lowItems = await window.checkLowInventory();
            if (lowItems.length === 0) {
                alert('All inventory items are above minimum quantities!');
            } else {
                const lowList = lowItems.map(item => {
                    const total = calculateTotalQuantity(item);
                    return `${item.Name}: ${total} ${item.UnitType || 'units'} / ${item.MinQty}`;
                }).join('\n');
                alert(`Items below minimum quantity:\n${lowList}`);
            }
        });
    }
    
    const printBtn = document.getElementById('print-table');
    if (printBtn && inventoryTable) {
        const newPrintBtn = printBtn.cloneNode(true);
        printBtn.parentNode.replaceChild(newPrintBtn, printBtn);
        newPrintBtn.addEventListener('click', () => { if (inventoryTable) inventoryTable.print(false, true); });
    }
    
    const consumeBtn = document.getElementById('consume-inventory');
    if (consumeBtn) {
        consumeBtn.addEventListener('click', async () => {
            if (!confirm('This will deduct the ingredients needed for the upcoming week\'s meals from your current inventory.\n\nAre you sure?')) {
                return;
            }
            const originalText = consumeBtn.innerHTML;
            consumeBtn.disabled = true;
            consumeBtn.innerHTML = '⏳ Processing...';
            try {
                const fullInventoryBefore = await window.fetchInventoryItems();
                const beforeMap = new Map();
                fullInventoryBefore.forEach(item => {
                    beforeMap.set(item.id, calculateTotalQuantity(item));
                });
                await window.takeOutInventory();
                const fullInventoryAfter = await window.fetchInventoryItems();
                decreasedItemIds.clear();
                fullInventoryAfter.forEach(item => {
                    const beforeQty = beforeMap.get(item.id);
                    const afterQty = calculateTotalQuantity(item);
                    if (beforeQty !== undefined && afterQty < beforeQty) {
                        decreasedItemIds.add(item.id);
                    }
                });
                console.log('Decreased item IDs (all locations):', Array.from(decreasedItemIds));
                await refreshInventory();
                alert('Inventory updated successfully!');
            } catch (error) {
                console.error('Failed to consume inventory:', error);
                alert('Error: ' + error.message);
            } finally {
                consumeBtn.disabled = false;
                consumeBtn.innerHTML = originalText;
            }
        });
    }
	
const addGroceriesBtn = document.getElementById('add-groceries');
if (addGroceriesBtn) {
  addGroceriesBtn.addEventListener('click', async () => {
    if (!confirm('Add groceries for the upcoming week to inventory?')) return;
    const originalText = addGroceriesBtn.innerHTML;
    addGroceriesBtn.disabled = true;
    addGroceriesBtn.innerHTML = '⏳ Processing...';
    try {
      const increasedIds = await window.enterGroceriesIntoInventory();
      // 🔥 Guard against undefined / non‑array
      if (Array.isArray(increasedIds)) {
        increasedItemIds.clear();
        increasedIds.forEach(id => increasedItemIds.add(id));
        await refreshInventory();
        alert('Groceries added successfully!');
      } else {
        console.error('enterGroceriesIntoInventory did not return an array:', increasedIds);
        alert('Error: Invalid response from inventory update.');
      }
    } catch (error) {
      console.error('Failed to add groceries:', error);
      alert('Error: ' + error.message);
    } finally {
      addGroceriesBtn.disabled = false;
      addGroceriesBtn.innerHTML = originalText;
    }
  });
}
    updateLastUpdated();
}

function updateAddCategoryButtonState(location) {
    const btn = document.getElementById('add-category');
    if (!btn) return;
    btn.disabled = false;
    btn.style.backgroundColor = '#007bff';
    btn.style.cursor = 'pointer';
    btn.title = 'Add a new category';
}

function updateLastUpdated() {
    const now = new Date();
    const lastUpdatedSpan = document.getElementById('last-updated');
    if (lastUpdatedSpan) lastUpdatedSpan.textContent = `Last updated: ${now.toLocaleTimeString()}`;
}

function checkForIncreasedFromTodo() {
  const stored = sessionStorage.getItem('inventory_increased_ids');
  if (stored) {
    try {
      const ids = JSON.parse(stored);
      increasedItemIds = new Set(ids);
      sessionStorage.removeItem('inventory_increased_ids');
    } catch (e) {}
  }
}

async function switchLocation(location, activeTabElement) {
	if (!tableReady) {
        console.warn('Table not ready yet – please wait');
        return;
    }
    if (!inventoryTable) return;
    if (hasUnsavedChanges || checkForUnsavedChanges()) {
        const confirmSwitch = confirm('You have unsaved changes. Switch location and lose changes?');
        if (!confirmSwitch) return;
        clearUnsavedChanges();
    }
    document.querySelectorAll('.location-tab').forEach(tab => {
        tab.style.backgroundColor = '#f0f0f0';
        tab.style.color = '#333';
    });
    if (activeTabElement) {
        activeTabElement.style.backgroundColor = '#007bff';
        activeTabElement.style.color = 'white';
    }
    window.currentLocation = location;
    await loadCategoriesForLocation(location);
    const allData = await window.fetchInventoryItems();
    let filteredData = allData.filter(item => item.location === location);
    const displayData = await getDataWithDummyRows(filteredData, location);

    // Ensure this location's categories have saved order entries
    initializeMissingOrders(displayData, location);

    // Apply custom order from localStorage (per location)
    const savedOrder = getSavedRowOrder();
    const locationOrder = savedOrder[location] || {};

    displayData.sort((a, b) => {
        if (a.isDummy && b.isDummy) return 0;
        if (a.isDummy) return 1;
        if (b.isDummy) return -1;
        if (a.category !== b.category) {
            return a.category.localeCompare(b.category);
        }
        const orderArray = locationOrder[a.category] || [];
        const indexA = orderArray.indexOf(a.id);
        const indexB = orderArray.indexOf(b.id);
        if (indexA !== -1 && indexB !== -1) return indexA - indexB;
        if (indexA !== -1) return -1;
        if (indexB !== -1) return 1;
        return (a.Name || '').localeCompare(b.Name || '');
    });

    inventoryTable.setData(displayData);
	
	const recentlyIncreased = JSON.parse(localStorage.getItem('recentlyIncreasedIds') || "[]");

inventoryTable.getRows().forEach(row => {
    const data = row.getData();
    if (recentlyIncreased.includes(data.ItemID)) {
        row.getElement().classList.add('quantity-increased');
    }
});
    
    // Apply highlights to decreased items AFTER rendering
    setTimeout(() => {
        const rows = inventoryTable.getRows();
        rows.forEach(row => {
            const data = row.getData();
            if (!data.isDummy && data.id && decreasedItemIds.has(data.id)) {
                row.getElement().style.backgroundColor = '#ffcccc';
                row.getElement().classList.add('quantity-decreased');
            }
        });
        attachGroupButtonListeners();
        enableCustomDragAndDrop();
    }, 50);
	
	setTimeout(() => {

    storeOriginalData(displayData.filter(item => !item.isDummy));
    clearUnsavedChanges();
    updateAddCategoryButtonState(location);
	
	}, 50);
}

// ===============================
// INITIALIZATION
// ===============================

async function initInventoryTable() {
    try {
        if (!window.fetchInventoryItems) {
            console.log('Waiting for database functions to load...');
            setTimeout(initInventoryTable, 500);
            return;
        }
        console.log('Loading inventory data...');
		await loadAllIngredients();
        const inventoryData = await window.fetchInventoryItems();
        console.log(`Loaded ${inventoryData.length} inventory items`);
        window.currentLocation = window.currentLocation || 'Stock';
        await loadCategoriesForLocation(window.currentLocation);
        let filteredData = inventoryData.filter(item => item.location === window.currentLocation);
        let displayData = await getDataWithDummyRows(filteredData, window.currentLocation);
		checkForIncreasedFromTodo();
        
        // Initialize localStorage for categories
        initializeMissingOrders(displayData, window.currentLocation);

        // Apply custom order from localStorage
        const savedOrder = getSavedRowOrder();
        const locationOrder = savedOrder[window.currentLocation] || {};

        displayData.sort((a, b) => {
            if (a.isDummy && b.isDummy) return 0;
            if (a.isDummy) return 1;
            if (b.isDummy) return -1;
            if (a.category !== b.category) {
                return a.category.localeCompare(b.category);
            }
            const orderArray = locationOrder[a.category] || [];
            const indexA = orderArray.indexOf(a.id);
            const indexB = orderArray.indexOf(b.id);
            if (indexA !== -1 && indexB !== -1) return indexA - indexB;
            if (indexA !== -1) return -1;
            if (indexB !== -1) return 1;
            return (a.Name || '').localeCompare(b.Name || '');
        });

        inventoryTable = new Tabulator("#example-table", {
            data: displayData,
            layout: "fitColumns",
            groupBy: "category",
            groupHeader: function(value, count, data) {
                const realCount = data.filter(row => !row.isDummy).length;
                return `<div style="display: flex; justify-content: space-between; align-items: center; width: 100%;">
                            <span style="font-weight: bold;">${value} (${realCount} item${realCount !== 1 ? 's' : ''})</span>
                            <div style="display: flex; gap: 8px;">
                                <button class="add-item-in-group" data-category="${value}" style="padding: 4px 12px; background-color: #28a745; color: white; border: none; border-radius: 4px; cursor: pointer; font-size: 12px;">+ Add Item</button>
                                <button class="delete-category-btn" data-category="${value}" style="padding: 4px 12px; background-color: #dc3545; color: white; border: none; border-radius: 4px; cursor: pointer; font-size: 12px; margin-right: 10px;">Delete Category</button>
                            </div>
                        </div>`;
            },
            pagination: "local",
            paginationSize: 20,
            movableColumns: true,
            initialSort: [],
            height: "500px",
            columns: [
                { title: "Name", field: "Name", editor: ingredientEditor, validator: "required", width: 180 },
                { title: "Category", field: "category", editor: "select", editorParams: { values: currentCategoryOptions, allowEmpty: false }, width: 120, editable: true },
                { title: "Full Cases", field: "NumUnits", editor: "number", editorParams: {step: "any"}, validator: ["required", "numeric", "min:0"], width: 140, headerTooltip: "Number of full containers/boxes that contain packages of ingredients" },
                { title: "#Pkgs in Case", field: "NumInUnit", editor: "number", editorParams: {step: "any"}, validator: ["required", "numeric", "min:0"], width: 165, headerTooltip: "Number of packages in a case (e.g., 24 cans per case)" },
                { title: "Surplus Pkgs", field: "SurplusPkgs", editor: "number", editorParams: {step: "any"}, validator: ["required", "numeric", "min:0"], width: 130, headerTooltip: "Extra packages beyond full cases" },
                { title: "Pack Size", field: "QtyInPkgs", editor: "number", editorParams: {step: "any"}, validator: ["required", "numeric", "min:0"], width: 110, headerTooltip: "Amount of food item contained in a package" },
                { title: "Unit", field: "UnitType", editor: "select", editorParams: { values: AVAILABLE_UNITS, allowEmpty: false }, width: 100, formatter: (cell) => cell.getValue() || "Package" },
                { title: "Par Lvl", field: "MinQty", editor: "number", editorParams: {step: "any"}, validator: ["required", "numeric", "min:0"], width: 100, headerTooltip: "Minimum number of packages before reorder" },
                { 
                    title: "Total Qty", 
                    field: "totalQty", 
                    formatter: (cell) => { 
                        const row = cell.getRow().getData(); 
                        const total = calculateTotalQuantity(row); 
                        const unit = row.UnitType || "Package"; 
                        const minQty = Number(row.MinQty) || 0;
                        const lowStockClass = total < minQty ? 'low-stock' : '';
                        return `<strong class="${lowStockClass}">${total} ${unit}</strong>`; 
                    },
                    width: 120, 
                    hozAlign: "center", 
                    headerTooltip: "Total amount of food item in storage"
                },
                { title: "Actions", field: "actions", formatter: (cell) => `<button class="delete-row-btn" data-id="${cell.getRow().getData().id || 'new'}" style="padding: 4px 8px; background-color: #dc3545; color: white; border: none; border-radius: 4px; cursor: pointer; font-size: 11px;">Delete</button>`, width: 100, hozAlign: "center", cellClick: (e, cell) => { if (e.target.classList.contains('delete-row-btn')) deleteRowWithConfirm(cell.getRow(), cell.getRow().getData()); } }
            ],
            cellEdited: () => markAsUnsaved(),
            rowAdded: (row) => {
                const rowData = row.getData();
                if (rowData.UnitType === undefined || rowData.UnitType === '' || !AVAILABLE_UNITS.includes(rowData.UnitType)) row.update({ UnitType: "Package" });
                if (rowData.NumUnits === undefined || rowData.NumUnits === '' || isNaN(rowData.NumUnits)) row.update({ NumUnits: 0 });
                if (rowData.NumInUnit === undefined || rowData.NumInUnit === '' || isNaN(rowData.NumInUnit)) row.update({ NumInUnit: 1 });
                if (rowData.SurplusPkgs === undefined || rowData.SurplusPkgs === '' || isNaN(rowData.SurplusPkgs)) row.update({ SurplusPkgs: 0 });
                if (rowData.QtyInPkgs === undefined || rowData.QtyInPkgs === '' || isNaN(rowData.QtyInPkgs)) row.update({ QtyInPkgs: 0 });
                if (rowData.MinQty === undefined || rowData.MinQty === '' || isNaN(rowData.MinQty)) row.update({ MinQty: 0 });
                if (!rowData.category) row.update({ category: 'Uncategorized' });
                markAsUnsaved();
                setTimeout(() => { const nameCell = row.getCell('Name'); if (nameCell) nameCell.edit(); }, 100);
            },
            rowDeleted: () => markAsUnsaved(),
            rowFormatter: (row) => {
                const data = row.getData();
                const rowElement = row.getElement();

                const firstCell = row.getCells()[0];
                if (firstCell) {
                    const cellElement = firstCell.getElement();
                    if (!cellElement.querySelector('.drag-handle')) {
                        const handle = document.createElement('span');
                        handle.className = 'drag-handle';
                        handle.innerHTML = '⋮⋮';
                        handle.style.cssText = 'display:inline-block; margin-right:8px; cursor:grab; font-size:18px; color:#888; vertical-align:middle;';
                        cellElement.insertBefore(handle, cellElement.firstChild);
                    }
                }

                if (data.isDummy) {
                    rowElement.classList.add('dummy-row');
                    rowElement.style.opacity = '0.5';
                    rowElement.style.backgroundColor = '#f9f9f9';
                    rowElement.style.fontStyle = 'italic';
                    row.getCells().forEach(cell => {
                        cell.getElement().style.backgroundColor = '#f9f9f9';
                        cell.getElement().style.pointerEvents = 'none';
                    });
                } else if (data.id && decreasedItemIds.has(data.id)) {
                    rowElement.classList.add('quantity-decreased');
                }
				if (!data.isDummy && data.id && increasedItemIds.has(data.id)) {
					rowElement.classList.add('quantity-increased');
					rowElement.style.backgroundColor = '#ccffcc'; // light green
				}
            }
        });

		setTimeout(() => {
        // --- CRITICAL: Store snapshot and mark ready IMMEDIATELY ---
        const realData = inventoryTable.getData().filter(item => !item.isDummy);
        storeOriginalData(realData);
        clearUnsavedChanges();   // also calls storeOriginalData again, but that's fine
        tableReady = true;

        // Hide loading overlay
        const loadingOverlay = document.getElementById('table-loading-overlay');
        if (loadingOverlay) loadingOverlay.style.display = 'none';
		}, 50);

        // Add toolbar (this creates the location tabs and buttons, all initially disabled)
        addInventoryToolbar();
		
		// Then after the table is initialized and toolbar added, highlight the correct tab.
		setTimeout(() => {
			const activeTab = Array.from(document.querySelectorAll('.location-tab')).find(
				tab => tab.textContent === window.currentLocation
			);
			if (activeTab) {
				document.querySelectorAll('.location-tab').forEach(tab => {
					tab.style.backgroundColor = '#f0f0f0';
					tab.style.color = '#333';
				});
				activeTab.style.backgroundColor = '#007bff';
				activeTab.style.color = 'white';
			}
		}, 150);

        // Now that the toolbar exists, enable the UI elements
        enableLocationTabs(true);
        const addCatBtn = document.getElementById('add-category');
        if (addCatBtn) addCatBtn.disabled = false;
		
		

        // Attach group button listeners and drag‑and‑drop after a short delay for DOM stability
        setTimeout(() => {
            attachGroupButtonListeners();
            enableCustomDragAndDrop();
        }, 100);

        setupBeforeUnloadWarning();

    } catch (error) {
        console.error('Error initializing inventory table:', error);
        const loadingOverlay = document.getElementById('table-loading-overlay');
        if (loadingOverlay) loadingOverlay.style.display = 'none';
        alert('Failed to load inventory data: ' + error.message);
    }
}

function enableLocationTabs(enable) {
    const tabs = document.querySelectorAll('.location-tab');
    tabs.forEach(tab => {
        if (enable) {
            tab.removeAttribute('disabled');
            tab.style.opacity = '1';
            tab.style.cursor = 'pointer';
        } else {
            tab.setAttribute('disabled', 'disabled');
            tab.style.opacity = '0.5';
            tab.style.cursor = 'not-allowed';
        }
    });
}

function enableCustomDragAndDrop() {
    const tableElement = document.querySelector("#example-table");
    const tbody = tableElement.querySelector(".tabulator-table");
    if (!tbody) return;

    if (window.inventorySortable) {
        window.inventorySortable.destroy();
    }

    window.inventorySortable = new Sortable(tbody, {
        handle: ".drag-handle",
        draggable: ".tabulator-row:not(.dummy-row):not(.tabulator-group)",
        animation: 150,
        onEnd: function(evt) {
            const row = inventoryTable.getRow(evt.item);
            if (!row) return;
            const data = row.getData();
            if (data.isDummy) {
                inventoryTable.setData(inventoryTable.getData());
                return;
            }

            // Get the new DOM order of rows
            const rowElements = Array.from(tbody.querySelectorAll('.tabulator-row'));
            const newRowDataOrder = rowElements.map(el => {
                const r = inventoryTable.getRow(el);
                return r ? r.getData() : null;
            }).filter(d => d !== null);

            // Reorder Tabulator's internal data to match DOM
            inventoryTable.setData(newRowDataOrder);

            // Re-apply any necessary styling/highlights
            setTimeout(() => {
                const rows = inventoryTable.getRows();
                rows.forEach(r => {
                    const d = r.getData();
                    if (!d.isDummy && d.id && decreasedItemIds.has(d.id)) {
                        r.getElement().classList.add('quantity-decreased');
                    }
                });
                attachGroupButtonListeners();
            }, 50);

            // Save the category order based on the updated internal order
            saveCategoryOrderFromTable(data.category);
        }
    });
}

function saveCategoryOrderFromTable(category) {
    const rowsInCategory = inventoryTable.getRows().filter(r => {
        const d = r.getData();
        return d.category === category && !d.isDummy && d.id != null;
    });
    
    if (rowsInCategory.length === 0) return;
    
    // All rows in this category share the same location (by table design)
    const location = rowsInCategory[0].getData().location;
    const orderedIds = rowsInCategory.map(r => r.getData().id);
    const uniqueOrderedIds = [...new Set(orderedIds)];
    
    if (uniqueOrderedIds.length > 0) {
        saveRowOrder(location, category, uniqueOrderedIds);
        console.log(`Order saved for location "${location}" category "${category}"`, uniqueOrderedIds);
    }
}

// Modal helper for showing generic modals
let currentModal = null;
function showModal(title, content) {
    if (currentModal) closeModal();
    const modal = document.createElement('div');
    modal.className = 'inventory-modal';
    modal.style.cssText = `position: fixed; top: 0; left: 0; right: 0; bottom: 0; background: rgba(0,0,0,0.5); display: flex; justify-content: center; align-items: center; z-index: 10001;`;
    const modalContent = document.createElement('div');
    modalContent.style.cssText = `background: white; border-radius: 10px; max-width: 500px; width: 90%; max-height: 80vh; overflow-y: auto; box-shadow: 0 4px 12px rgba(0,0,0,0.15);`;
    modalContent.innerHTML = `<div style="padding: 20px; border-bottom: 1px solid #ddd;"><h3 style="margin: 0;">${title}</h3></div><div style="padding: 20px;">${content}</div>`;
    modal.appendChild(modalContent);
    document.body.appendChild(modal);
    currentModal = modal;
}
function closeModal() {
    if (currentModal) { currentModal.remove(); currentModal = null; }
}

// Auto-initialize
function autoInit() {
    if (document.getElementById('example-table')) {
        window.currentLocation = getStoredLocation();
        initInventoryTable();
    } else {
        console.warn('Table container #example-table not found in DOM.');
    }
}
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', autoInit);
} else {
    autoInit();
}

// New function for automatic updates
async function autoRefreshInventory() {
    try {
        const newData = await window.fetchInventoryItems();
        if (inventoryTable && newData) {
            const oldDataMap = new Map();
            inventoryTable.getData().forEach(item => {
                if (!item.isDummy) oldDataMap.set(item.id, calculateTotalQuantity(item));
            });

            let filteredData = newData.filter(item => item.location === window.currentLocation);
            const displayData = await getDataWithDummyRows(filteredData, window.currentLocation);
            inventoryTable.setData(displayData);
            setTimeout(() => enableCustomDragAndDrop(), 100);
            storeOriginalData(displayData.filter(item => !item.isDummy));
            clearUnsavedChanges();
            
            const newRows = inventoryTable.getData();
            newRows.forEach(item => {
                if (item.isDummy) return;
                const oldQty = oldDataMap.get(item.id);
                const newQty = calculateTotalQuantity(item);
                if (oldQty !== undefined && newQty < oldQty) {
                    const row = inventoryTable.getRow(item.id);
                    if (row) row.getElement().classList.add('quantity-decreased');
                }
            });
            
            setTimeout(() => attachGroupButtonListeners(), 100);
        }
    } catch (error) {
        console.error('Error auto-refreshing inventory:', error);
    }
}

console.log('inventory.js loaded (location-specific ordering)');

// ===============================
// LISTEN FOR MEAL PLAN CHANGES
// ===============================

async function onMealPlanChanged() {
    console.log('Meal plan changed – updating inventory...');
    try {
        await window.takeOutInventory();
        await refreshInventory();
    } catch (err) {
        console.error('Failed to update inventory after meal plan change:', err);
    }
}