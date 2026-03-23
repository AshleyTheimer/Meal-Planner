// Sample Data (updated structure)
var tabledata = [
  {id:1, Name:"Lemon Gelatin", category:"Jello", Units:12, SurplusPkgs:3, QtyInPkgs:24, UnitOz:3, MinQty:10, NumInUnit:8},
  {id:2, Name:"Lime Gelatin", category:"Jello", Units:9, SurplusPkgs:2, QtyInPkgs:18, UnitOz:3, MinQty:10, NumInUnit:6},
  
  {id:3, Name:"Devil's Food Cake Mix", category:"Cake Mix", Units:15, SurplusPkgs:4, QtyInPkgs:30, UnitOz:15.25, MinQty:8, NumInUnit:2},
  {id:4, Name:"Yellow Cake Mix", category:"Cake Mix", Units:11, SurplusPkgs:1, QtyInPkgs:22, UnitOz:15.25, MinQty:8, NumInUnit:2},

  {id:5, Name:"Vanilla Pudding", category:"Pudding", Units:20, SurplusPkgs:6, QtyInPkgs:40, UnitOz:3.4, MinQty:12, NumInUnit:4},
  {id:6, Name:"Chocolate Pudding", category:"Pudding", Units:18, SurplusPkgs:5, QtyInPkgs:36, UnitOz:3.9, MinQty:12, NumInUnit:4},

  {id:7, Name:"Italian Dressing", category:"Misc.", Units:7, SurplusPkgs:2, QtyInPkgs:14, UnitOz:16, MinQty:6, NumInUnit:1},
  {id:8, Name:"Mustard", category:"Misc.", Units:10, SurplusPkgs:3, QtyInPkgs:20, UnitOz:12, MinQty:6, NumInUnit:1},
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
        {title:"Name", field:"Name", editor:"input"},
        {title:"Units", field:"Units", editor:"number"},
        {title:"Surplus Pkgs", field:"SurplusPkgs", editor:"number"},
        {title:"Qty in Pkgs", field:"QtyInPkgs", editor:"number"},
        {title:"Unit oz", field:"UnitOz", editor:"number"},
        {title:"Min Qty", field:"MinQty", editor:"number"},
        {title:"# in Unit", field:"NumInUnit", editor:"number"},
    ],
});


// Print button
document.getElementById("print-table").addEventListener("click", function(){
   table.print(false, true);
});


//print button
document.getElementById("print-table").addEventListener("click", function(){
   table.print(false, true);
});