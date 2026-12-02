/* Recipe selection and the independent drinks basket. */
(function (root, factory) {
  const node = typeof module === "object" && module.exports;
  const api = factory(node ? require("./needs.js") : root.PWN, node ? require("./recipe-studio.js") : root.PWRS);
  if (node) module.exports = api;
  else root.PWS = api;
})(typeof self !== "undefined" ? self : this, function (needs, studio) {
  "use strict";
  const validId = id => typeof id === "string" && /^[A-Za-z0-9][A-Za-z0-9_-]{0,64}$/.test(id)
    && id !== "constructor" && id !== "prototype";
  const isDrink = recipe => recipe?.slot === "snack" && recipe.drink?.category === "gut-health"
    && [7, 14].includes(recipe.drink.days);

  function mealRows(rows, recipes, selection) {
    if (!Array.isArray(selection)) return rows;
    const ids = selection.filter(id => Object.hasOwn(recipes, id) && !isDrink(recipes[id]));
    const existing = new Set(rows.map(row => row[0]));
    const selected = rows.flatMap(row => {
      const uses = ids.filter(id => Object.hasOwn(row[6], id)).map(id => [id, row[6][id]]);
      return uses.length ? [[...row.slice(0, 6), Object.fromEntries(uses)]] : [];
    });
    for (const id of ids) {
      const recipe = recipes[id];
      if (recipe.builtin) continue;
      const ingredients = Array.isArray(recipe.ingredients) ? recipe.ingredients : [];
      ingredients.slice(0, 200).forEach((line, index) => {
        const key = studio.shoppingKey(id, index);
        if (!key || existing.has(key) || !Array.isArray(line) || typeof line[1] !== "string" || !line[1].trim()) return;
        const [amount, name] = line;
        selected.push([key, "OTHER", name, String(amount || "Check amount"), 0, "unknown", { [id]: amount || "Check amount" }]);
      });
    }
    return selected;
  }

  function scaleAmount(amount, factor) {
    if (factor === 1) return String(amount ?? "");
    return String(amount ?? "").replace(/^\d+(?:\.\d+)?(?:[–-]\d+(?:\.\d+)?)?/, text =>
      text.replace(/\d+(?:\.\d+)?/g, n => String(Number((Number(n) * factor).toFixed(4)))));
  }

  function drinkRows(recipes, options = {}) {
    const days = options.days === 7 ? 7 : 14;
    const rows = new Map();
    for (const recipe of recipes) {
      const products = recipe.drink?.products;
      if (!isDrink(recipe) || !Array.isArray(recipe.ingredients) || !products || typeof products !== "object") continue;
      if (Array.isArray(options.ids) && !options.ids.includes(recipe.id)) continue;
      for (const [index,line] of recipe.ingredients.entries()) {
        if (!Array.isArray(line) || typeof line[1] !== "string" || !line[1].trim()) continue;
        const product = Object.hasOwn(products, line[1]) ? products[line[1]] : null;
        if (product?.optional && !options.extra) continue;
        if (!product && /^(?:drinking water|tap water|water for|final concentrate volume)/i.test(line[1])) continue;
        const amount = needs.parseRecipeAmount(line[0]);
        const unit = amount?.unit || product?.packUnit || "";
        const mapped = product && validId(product.id);
        const key = (mapped ? product.id : recipe.id + "-ingredient-" + index) + "-" + unit;
        const row = rows.get(key) || { name:line[1], store:"Choose store", ...(mapped ? product : {}), key, unit, required: 0, readable: true };
        if (amount) row.required += amount.max * days / recipe.drink.days;
        else row.readable = false;
        rows.set(key, row);
      }
    }
    return [...rows.values()].map(row => {
      const packs = row.readable && row.unit === row.packUnit && Number.isFinite(row.pack) && row.pack > 0
        ? Math.ceil(row.required / row.pack) : null;
      const estimate = packs !== null && Number.isInteger(row.cents) && row.cents >= 0 ? packs * row.cents : null;
      return { ...row, packs, estimate };
    });
  }

  function drinkTotals(rows, records) {
    let remaining = 0, paid = 0, unknown = 0, unpricedPurchases = 0;
    for (const record of Object.values(records || {})) {
      if (record?.status !== "bought") continue;
      if (Number.isInteger(record.paid) && record.paid >= 0) paid += record.paid;
      else unpricedPurchases++;
    }
    for (const row of rows) {
      const record = records?.[row.key];
      if (record?.status === "have" || record?.status === "bought") continue;
      if (row.estimate === null) unknown++;
      else remaining += row.estimate;
    }
    return { remaining, paid, unknown, unpricedPurchases };
  }

  function readDrinkImport(input) {
    const data = JSON.parse(input);
    if (data?.version !== 1 || !Array.isArray(data.recipes) || data.recipes.length < 1 || data.recipes.length > 10)
      throw new Error("Choose a Prepwise drinks file.");
    const clean = new Map();
    for (const entry of data.recipes) {
      const r = entry?.recipe;
      if (!validId(entry?.id) || clean.has(entry.id) || !isDrink(r) || typeof r.name !== "string" || !r.name.trim()
        || !Array.isArray(r.ingredients) || !Array.isArray(r.steps) || !Array.isArray(r.storage)
        || !r.ingredients.every(line => Array.isArray(line) && line.length === 2 && line.every(v => typeof v === "string"))
        || !r.steps.every(v => typeof v === "string") || !r.storage.every(v => typeof v === "string")) {
        throw new Error("One or more drink recipes are invalid.");
      }
      const strings = items => Array.isArray(items) ? items.filter(v => typeof v === "string") : [];
      const text = value => typeof value === "string" ? value : "";
      const d = r.drink;
      const products = Object.fromEntries(r.ingredients.flatMap(([,name]) => {
        const p = Object.hasOwn(d.products || {}, name) ? d.products[name] : null;
        if (!p || !validId(p.id) || !["g", "ml", "count"].includes(p.packUnit)) return [];
        return [[name, { id:p.id, name:text(p.name), store:text(p.store), pack:p.pack, packUnit:p.packUnit,
          packLabel:text(p.packLabel), cents:p.cents, url:studio.safeLink(p.url), note:text(p.note), optional:p.optional === true }]];
      }));
      clean.set(entry.id, { name:r.name.trim().slice(0,80), slot:"snack", serves:d.days,
        servingLabel:text(r.servingLabel), time:text(r.time), nutritionUnverified:true, oven:[],
        ingredients:r.ingredients, steps:r.steps, storage:r.storage, portion:strings(r.portion),
        notes:text(r.notes), sourceUrl:studio.safeLink(r.sourceUrl), drink:{ category:"gut-health", days:d.days,
          schedule:text(d.schedule), description:text(d.description), calories:text(d.calories),
          kcalMin:Number(d.kcalMin)||0, kcalMax:Number(d.kcalMax)||0,
          benefits:strings(d.benefits), safety:strings(d.safety), products } });
    }
    return Object.fromEntries(clean);
  }

  return { validId, isDrink, mealRows, scaleAmount, drinkRows, drinkTotals, readDrinkImport };
});
