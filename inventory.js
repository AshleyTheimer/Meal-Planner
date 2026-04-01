
// inventory.js - Complete inventory management with dummy rows for empty categories

const form = document.getElementById("ingredientForm");


// Global table variable
let inventoryTable = null;
let hasUnsavedChanges = false;
let originalData = new Map(); // Store original data for comparison
let categoriesToDelete = [];  // each element: { name, location }

// Available units for dropdown
const AVAILABLE_UNITS = [
    "Package", "c", "Tbsp", "tsp", "fl_oz", "pt", "qt", "gal", 
    "mL", "L", "g", "lb", "kg", "oz", "piece", "pinch"
];

// Initialize the inventory table
async function initInventoryTable() {
    try {
        // Check if database functions are available
        if (!window.fetchInventoryItems) {
            console.log('Waiting for database functions to load...');
            setTimeout(initInventoryTable, 500);
            return;
        }
        
        console.log('Loading inventory data...');
        
        // Fetch initial data from database
        const inventoryData = await window.fetchInventoryItems();
        console.log(`Loaded ${inventoryData.length} inventory items`);
        console.log('Sample data:', inventoryData[0]); // Debug: see what data looks like
        
        // Ensure current location is set (default to 'All')
        window.currentLocation = window.currentLocation || 'All';
        
        // Filter by current location and add dummy rows
        let filteredData = inventoryData;
        if (window.currentLocation !== 'All') {
            filteredData = inventoryData.filter(item => item.location === window.currentLocation);
        }
        const displayData = await getDataWithDummyRows(filteredData, window.currentLocation);
        
        // Store original data for change detection (only real items, not dummy)
        storeOriginalData(displayData.filter(item => !item.isDummy));
        
        // Make sure the table container exists
        const tableContainer = document.querySelector('#example-table');
        if (!tableContainer) {
            console.error('Table container #example-table not found');
            return;
        }
        
        // Destroy existing table if it exists
        if (inventoryTable) {
            inventoryTable.destroy();
        }
        
        // Create Table with custom group header
        inventoryTable = new Tabulator("#example-table", {
            data: displayData,
            layout: "fitColumns",
            groupBy: "category",
            groupHeader: function(value, count, data) {
			const realCount = data.filter(row => !row.isDummy).length;
			return `<div style="display: flex; justify-content: space-between; align-items: center; width: 100%;">
						<span style="font-weight: bold;">${value} (${realCount} item${realCount !== 1 ? 's' : ''})</span>
						<div style="display: flex; gap: 8px;">
							<button class="add-item-in-group" data-category="${value}" style="
								padding: 4px 12px;
								background-color: #28a745;
								color: white;
								border: none;
								border-radius: 4px;
								cursor: pointer;
								font-size: 12px;
							">+ Add Item</button>
							
							<button class="delete-category-btn" data-category="${value}" style="
								padding: 4px 12px;
								background-color: #dc3545;
								color: white;
								border: none;
								border-radius: 4px;
								cursor: pointer;
								font-size: 12px;
								margin-right: 10px;
							">Delete Category</button>
						</div>
					</div>`;
		},
            pagination: "local",
            paginationSize: 20,
            movableColumns: true,
            height: "500px",
            columns: [
                { title: "Name", field: "Name", editor: ingredientEditor, validator: "required", width: 180 },
                { title: "Category", field: "category", editor: "input", width: 120, editable: true },
                { 
                    title: "Unit", 
                    field: "UnitType", 
                    editor: "select", 
                    editorParams: {
                        values: AVAILABLE_UNITS,
                        allowEmpty: false
                    },
                    width: 100,
                    formatter: function(cell) {
                        const value = cell.getValue();
                        return value || "Package";
                    }
                },
                { 
                    title: "Full Containers", 
                    field: "NumUnits", 
                    editor: "number", 
                    validator: ["required", "numeric", "min:0"],
                    width: 140,
                    headerTooltip: "Number of full containers/boxes that contain packages of ingredients"
                },
                { 
                    title: "#Pkgs in Container", 
                    field: "NumInUnit", 
                    editor: "number", 
                    validator: ["numeric", "min:0"],
                    width: 165,
                    headerTooltip: "Number of packages in a container (e.g., 24 cans per case)"
                },
                { 
                    title: "Surplus Pkgs", 
                    field: "SurplusPkgs", 
                    editor: "number", 
                    validator: ["numeric", "min:0"],
                    width: 130,
                    headerTooltip: "Extra packages beyond full containers"
                },
                { 
                    title: "Qty in Pkg", 
                    field: "QtyInPkgs", 
                    editor: "number", 
                    validator: ["numeric", "min:0"],
                    width: 110,
                    headerTooltip: "Amount of food item contained in a package"
                },
                { 
                    title: "Min Qty", 
                    field: "MinQty", 
                    editor: "number", 
                    validator: ["numeric", "min:0"],
                    width: 100,
                    headerTooltip: "Minimum quantity before reorder"
                },
                { 
                    title: "Total Qty", 
                    field: "totalQty", 
                    formatter: function(cell) {
                        const row = cell.getRow().getData();
                        const total = calculateTotalQuantity(row);
                        const unit = row.UnitType || "Package";
                        return `<strong>${total} ${unit}</strong>`;
                    },
                    width: 120,
                    hozAlign: "center",
                    headerTooltip: "Total amount of food item in storage",
                    cellStyle: function(cell) {
                        const row = cell.getRow().getData();
                        const total = calculateTotalQuantity(row);
                        const minQty = Number(row.MinQty) || 0;
                        if (total < minQty) {
                            return { color: "red", fontWeight: "bold" };
                        }
                        return {};
                    }
                },
                {
                    title: "Actions",
                    field: "actions",
                    formatter: function(cell) {
                        const rowData = cell.getRow().getData();
                        return `<button class="delete-row-btn" data-id="${rowData.id || 'new'}" style="
                                    padding: 4px 8px;
                                    background-color: #dc3545;
                                    color: white;
                                    border: none;
                                    border-radius: 4px;
                                    cursor: pointer;
                                    font-size: 11px;
                                ">Delete</button>`;
                    },
                    width: 100,
                    hozAlign: "center",
                    cellClick: function(e, cell) {
                        if (e.target.classList.contains('delete-row-btn')) {
                            const row = cell.getRow();
                            const rowData = row.getData();
                            deleteRowWithConfirm(row, rowData);
                        }
                    }
                }
            ],
            cellEdited: function(cell) {
                // Mark that there are unsaved changes when a cell is edited
                markAsUnsaved();
            },
            rowAdded: function(row) {
                // When a row is added, just mark as unsaved - don't save to database yet
                const rowData = row.getData();
                
                // Set default values for empty fields if needed
                if (rowData.UnitType === undefined || rowData.UnitType === '' || !AVAILABLE_UNITS.includes(rowData.UnitType)) {
                    row.update({ UnitType: "Package" });
                }
                if (rowData.NumUnits === undefined || rowData.NumUnits === '' || isNaN(rowData.NumUnits)) {
                    row.update({ NumUnits: 0 });
                }
                if (rowData.NumInUnit === undefined || rowData.NumInUnit === '' || isNaN(rowData.NumInUnit)) {
                    row.update({ NumInUnit: 1 });
                }
                if (rowData.SurplusPkgs === undefined || rowData.SurplusPkgs === '' || isNaN(rowData.SurplusPkgs)) {
                    row.update({ SurplusPkgs: 0 });
                }
                if (rowData.QtyInPkgs === undefined || rowData.QtyInPkgs === '' || isNaN(rowData.QtyInPkgs)) {
                    row.update({ QtyInPkgs: 0 });
                }
                if (rowData.MinQty === undefined || rowData.MinQty === '' || isNaN(rowData.MinQty)) {
                    row.update({ MinQty: 0 });
                }
                if (!rowData.category) {
                    row.update({ category: 'Uncategorized' });
                }
                
                // Mark that there are unsaved changes
                markAsUnsaved();
                
                // Focus on the Name field for editing
                setTimeout(() => {
                    const nameCell = row.getCell('Name');
                    if (nameCell) {
                        nameCell.edit();
                    }
                }, 100);
            },
            rowDeleted: function(row) {
                // Mark that there are unsaved changes when a row is deleted
                markAsUnsaved();
            },
            rowFormatter: function(row) {
                const data = row.getData();
                if (data.isDummy) {
                    row.getElement().style.opacity = '0.5';
                    row.getElement().style.backgroundColor = '#f9f9f9';
                    row.getElement().style.fontStyle = 'italic';
                    // Disable cell editing for dummy rows
                    row.getCells().forEach(cell => {
                        cell.getElement().style.backgroundColor = '#f9f9f9';
                        cell.getElement().style.pointerEvents = 'none';
                    });
                }
            }
        });
        
        // Add event listeners for dynamically created group buttons
        setTimeout(() => {
            attachGroupButtonListeners();
        }, 100);
        
        // Add toolbar with Save button and Add Category button
        addInventoryToolbar();
        
        // Setup beforeunload event to warn about unsaved changes
        setupBeforeUnloadWarning();
        
    } catch (error) {
        console.error('Error initializing inventory table:', error);
        alert('Failed to load inventory data: ' + error.message);
    }
}

// Calculate total quantity
function calculateTotalQuantity(item) {
    return (Number(item.QtyInPkgs) || 0) * ((Number(item.NumUnits) || 0) * (Number(item.NumInUnit) || 0) + (Number(item.SurplusPkgs) || 0));
}

// Store original data for change detection
function storeOriginalData(data) {
    originalData.clear();
    data.forEach(item => {
        // Only store real items that have valid IDs
        if (!item.isDummy && item.id) {
            originalData.set(item.id, {
                Name: item.Name,
                category: item.category,
                UnitType: item.UnitType || "Package",
                NumUnits: Number(item.NumUnits) || 0,
                NumInUnit: Number(item.NumInUnit) || 0,
                SurplusPkgs: Number(item.SurplusPkgs) || 0,
                QtyInPkgs: Number(item.QtyInPkgs) || 0,
                MinQty: Number(item.MinQty) || 0,
                location: item.location
            });
        }
    });
}

// Check if there are any unsaved changes
function checkForUnsavedChanges() {
    if (!inventoryTable) return false;
    
    const currentData = inventoryTable.getData().filter(item => !item.isDummy);
    
    // Check if number of rows changed
    if (currentData.length !== originalData.size) {
        return true;
    }
    
    // Check each row for changes
    for (const item of currentData) {
        // If it's a new item (no original OR no id), it's a change
        if (!item.id || !originalData.has(item.id)) {
            return true;
        }
        
        const original = originalData.get(item.id);
        
        // Convert values to numbers for comparison
        const currentNumUnits = Number(item.NumUnits) || 0;
        const currentNumInUnit = Number(item.NumInUnit) || 0;
        const currentSurplusPkgs = Number(item.SurplusPkgs) || 0;
        const currentQtyInPkgs = Number(item.QtyInPkgs) || 0;
        const currentMinQty = Number(item.MinQty) || 0;
        
        // Compare each field
        if (original.Name !== item.Name ||
            original.category !== item.category ||
            original.UnitType !== item.UnitType ||
            original.NumUnits !== currentNumUnits ||
            original.NumInUnit !== currentNumInUnit ||
            original.SurplusPkgs !== currentSurplusPkgs ||
            original.QtyInPkgs !== currentQtyInPkgs ||
            original.MinQty !== currentMinQty) {
            return true;
        }
    }
    
    return false;
}

// Mark that there are unsaved changes
function markAsUnsaved() {
    hasUnsavedChanges = true;
    updateSaveButtonState();
}

// Clear unsaved changes flag
function clearUnsavedChanges() {
    hasUnsavedChanges = false;
    updateSaveButtonState();
    
    // Update stored original data to match current state (only real items)
    if (inventoryTable) {
        const currentData = inventoryTable.getData().filter(item => !item.isDummy);
        storeOriginalData(currentData);
    }
}

// Update save button appearance based on unsaved changes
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
    const currentData = allCurrentData.filter(item => !item.isDummy); // ignore dummy rows
    const changes = [];
    const errors = [];
    
    showSavingIndicator(true);
    
    try {
        const currentIds = new Set();
        for (const item of currentData) {
            if (item.id) currentIds.add(item.id);
        }
        
        // Process adds and updates
        for (const item of currentData) {
            const processedItem = {
                Name: item.Name ? item.Name.trim() : '',
                category: item.category || 'Uncategorized',
                location: item.location || 'Miscellaneous',
                UnitType: item.UnitType || "Package",
                NumUnits: Number(item.NumUnits) || 0,
                NumInUnit: Number(item.NumInUnit) || 1,
                SurplusPkgs: Number(item.SurplusPkgs) || 0,
                QtyInPkgs: Number(item.QtyInPkgs) || 0,
                MinQty: Number(item.MinQty) || 0
            };
            
            if (!item.id || item.id === undefined || item.id === null) {
                console.log('Adding new item:', processedItem.Name);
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
                        console.log('Updating item:', processedItem.Name);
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
                console.log('Deleting item:', original.Name);
                const result = await window.deleteInventoryItem(id);
                if (result.success) {
                    changes.push(`✓ Deleted "${original.Name}"`);
                } else {
                    errors.push(`✗ Failed to delete "${original.Name}": ${result.error}`);
                }
            }
        }
		
		// inventory.js – inside saveAllChanges()
		for (const cat of categoriesToDelete) {
			// Find CatID for this name+location
			const { data: category } = await window.supabaseClient
				.from('INVENTORY_CATEGORIES')
				.select('CatID')
				.eq('Name', cat.name)
				.eq('DefaultLocation', cat.location)
				.single();

			if (category) {
				// Check if any inventory items still use this CatID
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
					} else {
						errors.push(`✗ Failed to remove category "${cat.name}": ${deleteError.message}`);
					}
				}
			}
		}
		categoriesToDelete = []; // clear after processing
        
        
        // Show results
        showSaveResults(changes, errors);
        
        // Refresh data and reapply dummy rows
        const refreshedData = await window.fetchInventoryItems();
        let filteredData = refreshedData;
        if (window.currentLocation !== 'All') {
            filteredData = refreshedData.filter(item => item.location === window.currentLocation);
        }
        const displayData = await getDataWithDummyRows(filteredData, window.currentLocation);
        if (inventoryTable) {
            inventoryTable.setData(displayData);
            storeOriginalData(displayData.filter(item => !item.isDummy));
            clearUnsavedChanges();
            setTimeout(() => attachGroupButtonListeners(), 100);
        }
        
    } catch (error) {
        console.error('Error saving changes:', error);
        alert('Error saving changes: ' + error.message);
    } finally {
        showSavingIndicator(false);
    }
}

// Show saving indicator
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

// Show save results in a modal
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
                <p style="margin-top: 10px; font-size: 12px; color: #666;">Please fix the errors and try saving again. The rows with errors will remain in the table.</p>
            </div>
            ` : ''}
            <div style="margin-top: 20px; text-align: center;">
                <button id="close-save-results" style="
                    padding: 8px 20px;
                    background-color: #007bff;
                    color: white;
                    border: none;
                    border-radius: 4px;
                    cursor: pointer;
                ">Close</button>
            </div>
        </div>
    `;
    
    showModal('Save Results', modalContent);
    
    document.getElementById('close-save-results').addEventListener('click', closeModal);
}

// Setup beforeunload warning for unsaved changes
function setupBeforeUnloadWarning() {
    window.addEventListener('beforeunload', function(e) {
        if (hasUnsavedChanges || checkForUnsavedChanges()) {
            e.preventDefault();
            e.returnValue = 'You have unsaved changes. Are you sure you want to leave?';
            return 'You have unsaved changes. Are you sure you want to leave?';
        }
    });
    
    // Also handle navigation links (for in-page navigation)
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

// Show unsaved changes modal when trying to navigate away
function showUnsavedChangesModal(targetUrl) {
    const modalContent = `
        <div style="padding: 10px;">
            <h3>Unsaved Changes</h3>
            <p style="margin: 15px 0;">You have unsaved changes to your inventory. What would you like to do?</p>
            <div style="display: flex; gap: 10px; justify-content: center; margin-top: 20px;">
                <button id="save-and-leave" style="
                    padding: 8px 16px;
                    background-color: #28a745;
                    color: white;
                    border: none;
                    border-radius: 4px;
                    cursor: pointer;
                ">Save and Leave</button>
                <button id="leave-without-saving" style="
                    padding: 8px 16px;
                    background-color: #dc3545;
                    color: white;
                    border: none;
                    border-radius: 4px;
                    cursor: pointer;
                ">Leave Without Saving</button>
                <button id="stay-on-page" style="
                    padding: 8px 16px;
                    background-color: #6c757d;
                    color: white;
                    border: none;
                    border-radius: 4px;
                    cursor: pointer;
                ">Stay on Page</button>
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

// Function to delete row with confirmation
async function deleteRowWithConfirm(row, rowData) {
    const confirmDelete = confirm(`Are you sure you want to delete "${rowData.Name}"?`);
    
    if (!confirmDelete) {
        return;
    }
    
    // Mark as unsaved (actual deletion will happen on save)
    row.delete();
    markAsUnsaved();
    
    // Re-attach group button listeners after deletion
    setTimeout(() => {
        attachGroupButtonListeners();
    }, 100);
}

let allIngredients = [];

// Load ingredients from Supabase RPC
async function loadIngredients() {
    const { data, error } = await window.supabaseClient
        .rpc('get_ingredients_not_in_inventory', {});
    if (error) {
        console.error('Error fetching ingredients:', error);
        return;
    }
    allIngredients = data; // store globally
    console.log('Ingredients not in inventory:', data);
	
	setupIngredientFormHandler(allIngredients);
}

// Function to add a new item to a specific category
async function addItemToCategory(category) {
    if (!inventoryTable) return;

    // Ensure ingredients are loaded before adding the row
    if (allIngredients.length === 0) {
        await loadIngredients();
    }
    
    const currentLocation = window.currentLocation === 'All' ? 'Miscellaneous' : window.currentLocation;

    // Remove dummy row for this category if it exists
    const rows = inventoryTable.getRows();
    for (let i = 0; i < rows.length; i++) {
        const rowData = rows[i].getData();
        if (rowData.isDummy && rowData.category === category && rowData.location === currentLocation) {
            rows[i].delete();
            break;
        }
    }
    
    // Add real row (this returns a Promise that resolves to the new row)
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

    // Reattach group button listeners after row addition (in case group header refreshed)
    setTimeout(() => attachGroupButtonListeners(), 100);

    // Move the new row to the top of its category group (above existing items)
    const allRows = inventoryTable.getRows();
    let firstRealRowIndex = -1;
    for (let i = 0; i < allRows.length; i++) {
        const data = allRows[i].getData();
        if (!data.isDummy && data.category === category && data.location === currentLocation) {
            firstRealRowIndex = i;
            break;
        }
    }

    // If there is an existing real row and the new row is not already at that index, move it
    if (firstRealRowIndex !== -1) {
        const newRowIndex = allRows.indexOf(newRow);
        if (newRowIndex !== firstRealRowIndex) {
            // Move the new row before the first existing row
            newRow.move(firstRealRowIndex);
        }
    }

    // Scroll to and focus the name field of the new row
    setTimeout(() => {
        newRow.scrollTo();
        const nameCell = newRow.getCell('Name');
        if (nameCell) {
            nameCell.edit();
        }
    }, 200);
}

// inventory.js – replace the existing ingredientEditor

let isCommitting = false; // Flag to prevent double commit on blur

function ingredientEditor(cell, onRendered, success, cancel) {
    const input = document.createElement("input");
    input.type = "text";
    input.placeholder = "Ingredient name";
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
        positionSuggestions();
    });

    // Helper to update the dropdown
    function updateSuggestions(query) {
        suggestions.innerHTML = "";
        if (!query) {
            suggestions.style.display = "none";
            return;
        }

        const matches = (allIngredients || [])
            .filter(i => i.name && i.name.toLowerCase().includes(query.toLowerCase()))
            .sort((a, b) => {
                const aStarts = a.name.toLowerCase().startsWith(query.toLowerCase());
                const bStarts = b.name.toLowerCase().startsWith(query.toLowerCase());
                if (aStarts && !bStarts) return -1;
                if (!aStarts && bStarts) return 1;
                return a.name.localeCompare(b.name);
            })
            .slice(0, 6);

        matches.forEach(match => {
            const option = document.createElement("div");
            option.textContent = match.name;
            option.style.padding = "4px 8px";
            option.style.cursor = "pointer";
            option.addEventListener("mouseenter", () => option.style.background = "#f0f0f0");
            option.addEventListener("mouseleave", () => option.style.background = "white");
            option.addEventListener("mousedown", (e) => {
                e.preventDefault();      // prevent input blur
                isCommitting = true;      // mark that we are about to commit
                input.value = match.name;
                suggestions.style.display = "none";
                success(match.name);
                // reset flag after a short delay to allow blur to see it
                setTimeout(() => { isCommitting = false; }, 100);
            });
            suggestions.appendChild(option);
        });

        // Add "Add New Ingredient" option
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
            
            // Open the modal and wait for the new ingredient name
            const newName = await showAddIngredientModal(); // must return the new name or null
            if (newName) {
                // Reload the global ingredient list
                await loadIngredients();
                // Set the cell value and commit
                input.value = newName;
                isCommitting = true;
                success(newName);
                setTimeout(() => { isCommitting = false; }, 100);
            } else {
                // User cancelled – revert to previous value
                cancel();
            }
        });
        suggestions.appendChild(addOption);

        positionSuggestions();
        suggestions.style.display = "block";
    }

    input.addEventListener("input", () => {
        updateSuggestions(input.value);
    });

    input.addEventListener("blur", () => {
        // If we are already committing (e.g., from dropdown click), do nothing
        if (isCommitting) return;
        
        setTimeout(() => suggestions.style.display = "none", 200);
        const value = input.value.trim();
        if (!value) {
            cancel();
            return;
        }
        
        // Check if the value exists in the ingredient list
        const existing = allIngredients.find(i => i.name.toLowerCase() === value.toLowerCase());
        if (existing) {
            success(value);
        } else {
            alert(`"${value}" is not a known ingredient. Please select from the list or use "Add New Ingredient".`);
            cancel(); // revert to original value
        }
    });

    // Clean up suggestions when editor is destroyed
    const cleanup = () => {
        if (suggestions && suggestions.parentNode) suggestions.remove();
    };
    onRendered(() => {
        // Ensure cleanup runs when the editor is destroyed
        const destroy = cell.getRow().table.modules.edit.currentCell;
        if (destroy && destroy.destroyEditor) {
            const originalDestroy = destroy.destroyEditor;
            destroy.destroyEditor = function(...args) {
                cleanup();
                return originalDestroy.apply(this, args);
            };
        }
    });

    return input;
}


// Function to add a new category
async function addNewCategory() {
    const categoryName = prompt('Enter new category name:');
    if (!categoryName || categoryName.trim() === '') return;
	
	const location = window.currentLocation === 'All' 
    ? 'Miscellaneous' 
    : window.currentLocation;
    
    const trimmedName = categoryName.trim();
    
    try {
        const { data: existingCategory } = await window.supabaseClient
            .from('INVENTORY_CATEGORIES')
            .select('CatID')
            .eq('Name', trimmedName)
			.eq('DefaultLocation', location)
            .single();
        
        if (existingCategory) {
            //alert(`Category "${trimmedName}" already exists at location "${location}".`);
			alert(`Category "${trimmedName}" already exists here.`);
            return;
        }
        
        const { data: newCategory, error } = await window.supabaseClient
            .from('INVENTORY_CATEGORIES')
            .insert([{ 
				Name: trimmedName,
				DefaultLocation: location
			}])
            .select()
            .single();
        
        if (error) {
            console.error('Error creating category:', error);
            alert('Failed to create category: ' + error.message);
            return;
        }
        
        alert(`Category "${trimmedName}" created in ${location}!`);

		// ✅ Handle unsaved changes BEFORE refresh
		if (hasUnsavedChanges || checkForUnsavedChanges()) {
			const choice = confirm(
				"You have unsaved changes.\n\nPress OK to save and refresh.\nPress Cancel to refresh without saving."
			);

			if (choice) {
				await saveAllChanges();
			}
			// If cancel → continue without saving
		}

		// ✅ Refresh table so dummy row disappears immediately
		await refreshInventory();

		// Ask to add item AFTER refresh
		const addItem = confirm(`Would you like to add an item to "${trimmedName}"?`);
		if (addItem) {
			addItemToCategory(trimmedName);
		}
				
			} catch (error) {
				console.error('Error in addNewCategory:', error);
				alert('Failed to create category: ' + error.message);
			}
		}

// Function to attach event listeners to group buttons
function attachGroupButtonListeners() {
    // Existing Add Item Listeners
    document.querySelectorAll('.add-item-in-group').forEach(btn => {
        btn.onclick = (e) => {
            e.stopPropagation();
            addItemToCategory(btn.getAttribute('data-category'));
        };
    });

    // New Delete Category Listeners
    document.querySelectorAll('.delete-category-btn').forEach(btn => {
        btn.onclick = (e) => {
            e.stopPropagation();
            const category = btn.getAttribute('data-category');
            deleteCategoryWithConfirm(category);
        };
    });
}

function updateAddCategoryButtonState(location) {
    const btn = document.getElementById('add-category');
    if (!btn) return;

    if (location === 'All') {
        btn.disabled = true;
        btn.style.backgroundColor = '#ccc';
        btn.style.cursor = 'not-allowed';
        btn.title = 'Select a specific location to add a category';
    } else {
        btn.disabled = false;
        btn.style.backgroundColor = '#007bff';
        btn.style.cursor = 'pointer';
        btn.title = 'Add a new category';
    }
}

// Handler for group button clicks
function handleGroupButtonClick(e) {
    e.stopPropagation();
    const category = this.getAttribute('data-category');
    addItemToCategory(category);
}

// Refresh inventory data
async function refreshInventory() {
    if (hasUnsavedChanges || checkForUnsavedChanges()) {
        const confirmRefresh = confirm('You have unsaved changes. Refreshing will lose them. Continue?');
        if (!confirmRefresh) return;
    }
    
    try {
        const newData = await window.fetchInventoryItems();
        if (inventoryTable && newData) {
            let filteredData = newData;
            if (window.currentLocation !== 'All') {
                filteredData = newData.filter(item => item.location === window.currentLocation);
            }
            const displayData = await getDataWithDummyRows(filteredData, window.currentLocation);
            inventoryTable.setData(displayData);
            storeOriginalData(displayData.filter(item => !item.isDummy));
            clearUnsavedChanges();
            setTimeout(() => attachGroupButtonListeners(), 100);
        }
    } catch (error) {
        console.error('Error refreshing inventory:', error);
        alert('Failed to refresh inventory: ' + error.message);
    }
}

// Add toolbar with Save button, Add Category button, and Location Tabs
function addInventoryToolbar() {
    if (document.querySelector('.inventory-toolbar')) {
        return;
    }
    
    // --- Create the main toolbar ---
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
        <button id="save-inventory" class="btn btn-success" style="
            padding: 8px 16px; 
            cursor: pointer; 
            background-color: #28a745; 
            color: white; 
            border: none; 
            border-radius: 4px;
            font-weight: bold;
        ">💾 Save Changes</button>
        <button id="add-category" class="btn btn-primary" style="
            padding: 8px 16px; 
            cursor: pointer; 
            background: #007bff; 
            color: white; 
            border: none; 
            border-radius: 4px;
            font-weight: bold;
        ">📁 Add New Category</button>
        <button id="refresh-inventory" class="btn btn-secondary" style="
            padding: 8px 16px; 
            cursor: pointer; 
            background: #6c757d; 
            color: white; 
            border: none; 
            border-radius: 4px;
        ">🔄 Refresh</button>
        <button id="export-inventory" class="btn btn-secondary" style="
            padding: 8px 16px; 
            cursor: pointer; 
            background: #28a745; 
            color: white; 
            border: none; 
            border-radius: 4px;
        ">📊 Export CSV</button>
        <button id="check-low-inventory" class="btn btn-warning" style="
            padding: 8px 16px; 
            cursor: pointer; 
            background: #ffc107; 
            color: #333; 
            border: none; 
            border-radius: 4px;
        ">⚠️ Check Low Stock</button>
        <button id="print-table" class="btn btn-secondary" style="
            padding: 8px 16px; 
            cursor: pointer; 
            background: #17a2b8; 
            color: white; 
            border: none; 
            border-radius: 4px;
        ">🖨️ Print</button>
        <span id="last-updated" style="margin-left: auto; font-size: 12px; color: #666;"></span>
    `;
    
    const tableContainer = document.querySelector('#example-table');
    if (tableContainer && tableContainer.parentNode) {
        tableContainer.parentNode.insertBefore(toolbar, tableContainer);
    } else {
        console.error('Table container not found');
        return;
    }
    
    // --- Create the location tab bar ---
    const locationBar = document.createElement('div');
    locationBar.className = 'inventory-location-bar';
    locationBar.style.marginBottom = '10px';
    locationBar.style.padding = '5px';
    locationBar.style.borderBottom = '1px solid #ddd';
    locationBar.style.display = 'flex';
    locationBar.style.gap = '10px';
    
    const locations = ['All', 'Stock', 'Bakers', 'Cooler', 'Freezer', 'Miscellaneous'];
    locations.forEach(loc => {
        const tab = document.createElement('button');
        tab.textContent = loc;
        tab.className = 'location-tab';
        tab.style.padding = '8px 16px';
        tab.style.cursor = 'pointer';
        tab.style.backgroundColor = loc === 'All' ? '#007bff' : '#f0f0f0';
        tab.style.color = loc === 'All' ? 'white' : '#333';
        tab.style.border = 'none';
        tab.style.borderRadius = '4px';
        tab.style.transition = 'all 0.2s';
        tab.addEventListener('click', () => switchLocation(loc, tab));
        locationBar.appendChild(tab);
    });
    
    // Insert location bar right after the toolbar (before the table)
    if (tableContainer && tableContainer.parentNode) {
        tableContainer.parentNode.insertBefore(locationBar, tableContainer);
    }
    
    // Initialize current location (used by other functions)
    window.currentLocation = 'All';
	
	// After setting default location
	window.currentLocation = 'All';

	// Add this line
	updateAddCategoryButtonState('All');
    
    // --- Attach event listeners for toolbar buttons ---
    const saveBtn = document.getElementById('save-inventory');
    if (saveBtn) {
        saveBtn.addEventListener('click', saveAllChanges);
    }
    
    const addCategoryBtn = document.getElementById('add-category');
    if (addCategoryBtn) {
        addCategoryBtn.addEventListener('click', addNewCategory);
    }
    
    const refreshBtn = document.getElementById('refresh-inventory');
    if (refreshBtn) {
        refreshBtn.addEventListener('click', refreshInventory);
    }
    
    const exportBtn = document.getElementById('export-inventory');
    if (exportBtn && window.exportInventoryToCSV) {
        exportBtn.addEventListener('click', async () => {
            await window.exportInventoryToCSV();
        });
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
        newPrintBtn.addEventListener('click', () => {
            if (inventoryTable) {
                inventoryTable.print(false, true);
            }
        });
    }
    
    updateLastUpdated();
}

// Modal functions
let currentModal = null;

function showModal(title, content) {
    if (currentModal) {
        closeModal();
    }
    
    const modal = document.createElement('div');
    modal.className = 'inventory-modal';
    modal.style.cssText = `
        position: fixed;
        top: 0;
        left: 0;
        right: 0;
        bottom: 0;
        background: rgba(0,0,0,0.5);
        display: flex;
        justify-content: center;
        align-items: center;
        z-index: 10001;
    `;
    
    const modalContent = document.createElement('div');
    modalContent.style.cssText = `
        background: white;
        border-radius: 10px;
        max-width: 500px;
        width: 90%;
        max-height: 80vh;
        overflow-y: auto;
        box-shadow: 0 4px 12px rgba(0,0,0,0.15);
    `;
    
    modalContent.innerHTML = `
        <div style="padding: 20px; border-bottom: 1px solid #ddd;">
            <h3 style="margin: 0;">${title}</h3>
        </div>
        <div style="padding: 20px;">
            ${content}
        </div>
    `;
    
    modal.appendChild(modalContent);
    document.body.appendChild(modal);
    currentModal = modal;
}


function updateLastUpdated() {
    const now = new Date();
    const lastUpdatedSpan = document.getElementById('last-updated');
    if (lastUpdatedSpan) {
        lastUpdatedSpan.textContent = `Last updated: ${now.toLocaleTimeString()}`;
    }
}

// Switch location tab
async function switchLocation(location, activeTabElement) {
    if (!inventoryTable) return;
    
    // Check for unsaved changes before switching
    if (hasUnsavedChanges || checkForUnsavedChanges()) {
        const confirmSwitch = confirm('You have unsaved changes. Switch location and lose changes?');
        if (!confirmSwitch) return;
        clearUnsavedChanges();
    }
    
    // Update active tab styling
    document.querySelectorAll('.location-tab').forEach(tab => {
        tab.style.backgroundColor = '#f0f0f0';
        tab.style.color = '#333';
    });
    if (activeTabElement) {
        activeTabElement.style.backgroundColor = '#007bff';
        activeTabElement.style.color = 'white';
    }
    
    window.currentLocation = location;
    
    // Fetch all data and filter
    const allData = await window.fetchInventoryItems();
    let filteredData = allData;
    if (location !== 'All') {
        filteredData = allData.filter(item => item.location === location);
    }
    
    // Add dummy rows for empty categories
    const displayData = await getDataWithDummyRows(filteredData, location);
    
    // Update table data
    inventoryTable.setData(displayData);
    storeOriginalData(displayData.filter(item => !item.isDummy));
    clearUnsavedChanges();
    
    // Re-attach group buttons
    setTimeout(() => attachGroupButtonListeners(), 100);
	
	window.currentLocation = location;

updateAddCategoryButtonState(location);
}

async function getDataWithDummyRows(realItems, location) {
    if (!window.supabaseClient) {
        console.warn('Supabase client not ready, skipping dummy rows');
        return realItems;
    }

    // use the function param, not global
    if (location === 'All') {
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
            if (item.category && item.location === location) {
                categoriesWithItems.add(item.category);
            }
        });

        const dummyRows = [];

        categories.forEach(cat => {
            // only match categories for THIS location
            if (
                cat.DefaultLocation === location &&
                !categoriesWithItems.has(cat.Name)
            ) {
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

document.addEventListener('DOMContentLoaded', () => {
    initInventoryTable();
});

// Auto-initialize when page is ready
function autoInit() {
    if (document.getElementById('example-table')) {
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

function closeModal() {
    if (currentModal) {
        currentModal.remove();
        currentModal = null;
    }
}

async function deleteCategoryWithConfirm(category) {
    const rows = inventoryTable.getRows().filter(row => row.getData().category === category);
    const realItems = rows.filter(row => !row.getData().isDummy);

    const message = realItems.length > 0 
        ? `Are you sure? This will delete the category "${category}" and all ${realItems.length} items inside it.`
        : `Delete the empty category "${category}"?`;

    if (confirm(message)) {
        // 1. Add to our "pending deletion" list
        categoriesToDelete.push({ name: category, location: window.currentLocation });
        
        // 2. Remove rows from the UI
        rows.forEach(row => row.delete());
        
        markAsUnsaved();
        setTimeout(() => attachGroupButtonListeners(), 100);
    }
}

console.log('inventory.js loaded');
