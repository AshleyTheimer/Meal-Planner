// Sample Data
var tabledata = [
  {id:1, ItemID:"Lemon", category: "Jello", Unit: 10, extraUnits: 5, LastUpdate: "2/14"},
  {id:2, ItemID:"Lime", category: "Jello", Unit: 10, extraUnits: 5, LastUpdate: "2/14"},
  {id:3, ItemID:"Devil's Food", category: "Cake Mix", Unit: 10, extraUnits: 5, LastUpdate: "2/14"},
  {id:4, ItemID:"Yellow", category: "Cake Mix", Unit: 10, extraUnits: 5, LastUpdate: "2/14"},
  {id:5, ItemID:"Vanilla", category: "Pudding", Unit: 10, extraUnits: 5, LastUpdate: "2/14"},
  {id:6, ItemID:"Chocolate", category: "Pudding", Unit: 10, extraUnits: 5, LastUpdate: "2/14"},
  {id:5, ItemID:"Italian", category: "Misc.", Unit: 10, extraUnits: 5, LastUpdate: "2/14"},
  {id:6, ItemID:"Mustard", category: "Misc.", Unit: 10, extraUnits: 5, LastUpdate: "2/14"},
];

// Create Table
var table = new Tabulator("#example-table", {
    data:tabledata,
    layout:"fitColumns",
	groupBy:"category",
    pagination:"local",
    paginationSize:20,
    movableColumns:true,
    columns:[
		//Item (Ex: Lemon)
        {title:"Item", field:"ItemID"},
		//Units. (Ex: 2 boxes of packets)
		{title: "Units", field: "Unit", editor:"input"},
		//Extra Units (Ex: 2 leftover packets)
		{title: "extraUnits", field: "extraUnits", editor:"input"},
		//Last Update (Ex: 2/14)
		{title:"Last Update", field:"LastUpdate", editor:"input"},
    ],
});


//print button
document.getElementById("print-table").addEventListener("click", function(){
   table.print(false, true);
});

/* CREATE TABLE "INVENTORY_ITEMS" (
  "ItemID"         SERIAL      PRIMARY KEY,
  "IngredientID"   INTEGER     NOT NULL,
  "OnHandQty"      FLOAT       NOT NULL,
  "Unit"           "Units"     NOT NULL,
  "MinQty"         INTEGER     NOT NULL,
  "LastUpdate"     DATE        NOT NULL DEFAULT CURRENT_DATE,
  FOREIGN KEY ("IngredientID") REFERENCES "INGREDIENTS"("IngredientID")
); */