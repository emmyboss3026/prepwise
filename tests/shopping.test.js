"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const shop = require("../js/shopping.js");

const lemon = { id:"lemon", pack:200, packUnit:"ml", cents:119 };
const chia = { id:"chia", pack:300, packUnit:"g", cents:235, optional:true };
const pineapple = { id:"pineapple", pack:490, packUnit:"g", cents:229 };
const drink = (id, days, ingredients, products) => ({
  id, name:id, slot:"snack", ingredients, steps:[], storage:[],
  drink:{ category:"gut-health", days, products }
});
const juice = drink("juice",7,[["350 g","Fruit"],["17.5 ml","Lemon"],["As needed","Drinking water"]],{Fruit:pineapple,Lemon:lemon});
const warm = drink("warm",14,[["30 ml","Lemon"],["28 g","Chia"]],{Lemon:lemon,Chia:chia});

test("drink shopping uses drained weight and combines shared ingredients before estimating whole packs", () => {
  const rows=shop.drinkRows([juice,warm]);
  assert.deepEqual(rows.map(({key,required,packs,estimate})=>[key,required,packs,estimate]),[
    ["pineapple-g",700,2,458],["lemon-ml",65,1,119]
  ]);
  const weekly=shop.drinkRows([juice,warm],{days:7,extra:true});
  assert.deepEqual(weekly.map(r=>r.required),[350,32.5,14]);
  assert.equal(weekly[0].packs,1);
  assert.equal(shop.scaleAmount("0.7 g",0.5),"0.35 g");
  assert.equal(shop.scaleAmount("As needed",2),"As needed");
});

test("a drink selection never drops previous paid totals and unknown prices stay separate", () => {
  const rows=shop.drinkRows([juice,warm],{ids:["warm"]});
  const totals=shop.drinkTotals(rows,{"pineapple-g":{status:"bought",paid:458},"lemon-ml":{status:"have"}});
  assert.deepEqual(totals,{remaining:0,paid:458,unknown:0,unpricedPurchases:0});
  const edited=drink("edited",7,[["10 g","New ingredient"]],{});
  assert.equal(shop.drinkTotals(shop.drinkRows([edited])).unknown,1);
});

test("meal picks preserve known product IDs, omit other meals and include unpriced custom ingredients", () => {
  const base=[
    ["shared","BILLA","Chicken","2 packs",8,"est",{A:"400 g",B:"500 g"}],
    ["b-only","OTHER","Beans","1 can",2,"est",{B:"1 can"}]
  ];
  const recipes={A:{builtin:true},B:{builtin:true},custom:{ingredients:[["100 g","Oats"]]},juice};
  assert.equal(shop.mealRows(base,recipes,null),base);
  assert.deepEqual(shop.mealRows(base,recipes,["A","custom","juice"]).map(row=>[row[0],row[5],Object.keys(row[6])]),[
    ["shared","est",["A"]],["ri-custom-0","unknown",["custom"]]
  ]);
  assert.deepEqual(shop.mealRows(base,recipes,[]),[]);
});

test("drink import rejects unsafe IDs and retains only recognised recipe fields", () => {
  const clean=shop.readDrinkImport(JSON.stringify({version:1,recipes:[{id:"juice",recipe:{...juice,builtin:true,sourceUrl:"javascript:alert(1)"}}]}));
  assert.equal(clean.juice.builtin,undefined);
  assert.equal(clean.juice.sourceUrl,"");
  assert.throws(()=>shop.readDrinkImport(JSON.stringify({version:1,recipes:[{id:"constructor",recipe:juice}]})));
});
