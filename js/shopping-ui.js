/* Shopping controls use the existing render, event delegation and account settings. */
const drinkRecipes = () => Object.values(R()).filter(PWS.isDrink);
const mealPicks = (trip = S.trip) => S.settings.shopMealPicks?.[trip];
const shopMealItems = (trip = S.trip) => PWS.mealRows(items(trip), R(), mealPicks(trip)).map(row => {
  const estimate = S.settings.mealItemEstimates?.[trip]?.[row[0]];
  return row[5] === "unknown" && Number.isFinite(estimate) && estimate >= 0
    ? [row[0], row[1], row[2], row[3], estimate, "est", row[6]] : row;
});
const shopProduct = id => shopMealItems().find(item => item[0] === id) || items().find(item => item[0] === id);

function mealShopPicker() {
  const recipes = Object.values(R()).filter(r => !PWS.isDrink(r));
  const saved = mealPicks();
  const picks = Array.isArray(saved) ? saved : null;
  return `<section class="card shopping-planner" aria-labelledby="shop-meal-title">
    <div class="row between"><h3 id="shop-meal-title">Shop by meal</h3>
    ${Array.isArray(picks) ? '<button class="chip" type="button" data-act="allshopmeals">Restore full list</button>' : ""}</div>
    <form data-form="shopmeals">
      <fieldset class="shopping-picks"><legend>Meals for this trip</legend>
      ${recipes.map(r => `<label><input type="checkbox" name="meal" value="${esc(r.id)}" ${picks?.includes(r.id) ? "checked" : ""}><span>${esc(r.name)}</span></label>`).join("")}
      </fieldset>
      <div class="row"><button class="btn" type="submit">Shop selected meals</button>
      ${Array.isArray(picks) ? `<span class="muted small">${picks.length} selected · Pack estimates use the listed quantities.</span>` : ""}</div>
    </form>
  </section>`;
}

function separateDrinkBasket() {
  return S.settings.drinkBaskets?.[S.trip] || {};
}

function updateDrinkBasket(patch) {
  S.settings.drinkBaskets = { ...S.settings.drinkBaskets, [S.trip]: { ...separateDrinkBasket(), ...patch } };
  putSettings();
}

const drinkBasketRows = () => PWS.drinkRows(drinkRecipes(), separateDrinkBasket());

function drinkShopView() {
  const recipes = drinkRecipes(), basket = separateDrinkBasket(), days = basket.days === 7 ? 7 : 14;
  const rows = drinkBasketRows();
  const amounts = PWS.drinkTotals(rows, basket.records);
  const budget = PW.parseBudget(basket.budget).value;
  const available = budget === null ? null : budget - (amounts.remaining + amounts.paid) / 100;
  return `<section class="card shopping-planner" aria-labelledby="drink-shop-title">
    <div><h3 id="drink-shop-title">Gut Health Drinks</h3><p class="muted small">Drink purchases use their own budget and receipt photos.</p></div>
    <form data-form="drinkbasket">
      <fieldset class="shopping-picks"><legend>Drinks to shop for</legend>
      ${recipes.map(r => `<label><input type="checkbox" name="drink" value="${esc(r.id)}" ${!Array.isArray(basket.ids) || basket.ids.includes(r.id) ? "checked" : ""}><span>${esc(r.name)}</span></label>`).join("")}
      </fieldset>
      <div class="row shopping-plan-controls">
        <label class="f">Supply<select name="days"><option value="7" ${days === 7 ? "selected" : ""}>7 days</option><option value="14" ${days === 14 ? "selected" : ""}>14 days</option></select></label>
        <label><input type="checkbox" name="chia" ${basket.extra ? "checked" : ""}> Include optional chia</label>
        <button class="btn" type="submit">Update drink list</button>
      </div>
    </form>
    <div class="row between"><label class="f">Drink budget (€)<input id="drink-budget" type="text" inputmode="decimal" data-act="drinkbudget" value="${budget === null ? "" : esc(budget)}" placeholder="Set a budget"></label>
      <div><strong>${eur(amounts.remaining / 100)} estimated to buy</strong><p class="small muted">${eur(amounts.paid / 100)} paid${amounts.unknown ? ` · ${amounts.unknown} item(s) without an estimate` : ""}${amounts.unpricedPurchases ? ` · ${amounts.unpricedPurchases} purchase(s) without a total` : ""}</p>
        ${available === null ? "" : `<p class="small">${eur(Math.abs(available))} ${available < 0 ? "over" : "left in"} budget based on known amounts</p>`}</div></div>
    <p class="small muted">Online price references exclude shipping. Some ingredients can be marked “I have it” if they’re already in your pantry.</p>
    ${rows.length ? `<ul class="drink-groceries">${rows.map(drinkGrocerRow).join("")}</ul>` : '<p class="muted">Select a drink to see its ingredients.</p>'}
  </section>`;
}

function drinkGrocerRow(row) {
  const record = separateDrinkBasket().records?.[row.key];
  const link = PWRS.safeLink(row.url);
  const product = esc(row.name || "Ingredient"), key = esc(row.key);
  return `<li class="item"><div>
    <b>${product}</b><span class="meta">Need ${row.readable ? esc(Number(row.required.toFixed(4)) + " " + row.unit) : "check recipe"}${row.packs === null ? "" : ` · Buy ${row.packs} × ${esc(row.packLabel || (row.pack + " " + row.packUnit))}`}</span>
    <span class="meta">${link ? `<a href="${esc(link)}" target="_blank" rel="noopener noreferrer">${esc(row.store)} ↗</a>` : esc(row.store)}${row.note ? " · " + esc(row.note) : ""}</span>
    </div><span class="price">${row.estimate === null ? "Check price" : eur(row.estimate / 100)}<small>${row.estimate === null ? "" : "estimated checkout"}</small></span>
    <div class="acts">${[["have","I have it"],["bought","Bought"]].map(([status,label]) => `<button class="chip" type="button" data-act="drinkstatus" data-key="${key}" data-status="${status}" aria-pressed="${record?.status === status}">${label}</button>`).join("")}
      ${record?.status === "bought" ? `<label class="f">Paid (€) for ${product}<input type="text" inputmode="decimal" data-act="drinkpaid" data-key="${key}" value="${Number.isInteger(record.paid) ? esc((record.paid / 100).toFixed(2)) : ""}"></label>` : ""}</div>
    ${record?.status === "bought" ? purchasePhotoControls("drinks", row.key, row.name) : ""}
  </li>`;
}

function drinkJournal() {
  const recipes = drinkRecipes();
  if (!recipes.length) return "";
  const day = S.drinkDay || today();
  const logged = recipes.filter(r => S.settings.drinkLog?.[r.id]?.[day] === true);
  const low = logged.reduce((sum,r) => sum + (Number(r.drink.kcalMin) || 0), 0);
  const high = logged.reduce((sum,r) => sum + (Number(r.drink.kcalMax) || 0), 0);
  return `<section class="card shopping-planner"><div class="row between"><h3>Gut Health Drinks</h3>
    <label class="f">Log date<input id="drink-log-day" type="date" data-act="drinkday" value="${esc(day)}" max="${today()}"></label></div>
    <ul>${recipes.map(r => `<li class="item"><span><b>${esc(r.name)}</b><span class="meta">${esc(r.drink.schedule)}</span></span>
      <button class="chip" type="button" data-act="drinklog" data-id="${esc(r.id)}" aria-pressed="${S.settings.drinkLog?.[r.id]?.[day] === true}" aria-label="Log ${esc(r.name)}">${S.settings.drinkLog?.[r.id]?.[day] === true ? "Drank" : "Mark drank"}</button></li>`).join("")}</ul>
    ${logged.length && high > 0 ? `<p class="small muted">Drinks logged: about ${low}–${high} kcal before optional extra chia.</p>` : ""}
  </section>`;
}

function drinkGuide(recipe, factor) {
  const d = recipe.drink;
  const benefits = Array.isArray(d.benefits) ? d.benefits : [];
  const safety = Array.isArray(d.safety) ? d.safety : [];
  const list = entries => `<ul class="drink-guide-list">${entries.map(entry => `<li>${esc(entry)}</li>`).join("")}</ul>`;
  return `<section class="card"><h3>Serving, nutrition and prep schedule</h3>
  <p>${esc(d.description)}</p><p><strong>${esc(recipe.servingLabel)} · ${esc(d.calories)}</strong></p><p>${esc(d.schedule)}</p>
  <p class="small muted">This batch makes ${esc(d.days * factor)} daily portions. Calories are estimated per serving.</p>
  <label class="f">First prep reminder<input id="drink-reminder-start" type="date" value="${today()}"></label>
  <div class="row"><button class="chip" type="button" data-act="drinkreminder" data-id="${esc(recipe.id)}">Add ${d.days === 7 ? "weekly" : "fortnightly"} calendar reminder</button>
    <button class="chip" type="button" data-act="logdrinks">Log a daily serving</button></div></section>
  ${benefits.length ? `<section class="card"><h3>What the ingredients add</h3>${list(benefits)}</section>` : ""}
  ${safety.length ? `<section class="note"><h3>Preparation and safety</h3>${list(safety)}</section>` : ""}`;
}

function purchasePhotoControls(basket, id, name) {
  const data = `data-basket="${basket}" data-product="${esc(id)}"`;
  return `<details class="purchase-photo" ${data}>
    <summary>Purchase photo<span class="purchase-photo-saved" hidden> · saved</span></summary>
    <p class="small muted">Photos are saved in this browser.</p>
    <img class="purchase-photo-image" alt="Saved purchase photo of ${esc(name)}" hidden>
    <div class="row"><label class="f">Take photo<input type="file" accept="image/jpeg,image/png,image/webp" capture="environment" data-act="purchasephoto"></label>
    <label class="f">Choose photo<input type="file" accept="image/jpeg,image/png,image/webp" data-act="purchasephoto"></label>
    <button class="chip" type="button" data-act="removepurchasephoto" hidden>Remove photo</button></div>
    <p class="small" role="status"></p></details>`;
}

const purchasePhotoUrls = new Set();
function releasePurchasePhotoUrls() {
  for (const url of purchasePhotoUrls) URL.revokeObjectURL(url);
  purchasePhotoUrls.clear();
}

function purchasePhotoKey(panel) {
  return [S.user ? "account:" + S.user.id : "guest", panel.dataset.basket, S.trip, panel.dataset.product];
}

function showPurchasePhoto(panel, file) {
  const image = panel.querySelector("img");
  if (image.src && purchasePhotoUrls.delete(image.src)) URL.revokeObjectURL(image.src);
  if (file) {
    const url = URL.createObjectURL(file);
    purchasePhotoUrls.add(url);
    image.src = url;
  } else image.removeAttribute("src");
  image.hidden = !file;
  panel.querySelector(".purchase-photo-saved").hidden = !file;
  panel.querySelector('button[data-act="removepurchasephoto"]').hidden = !file;
}

function mountPurchasePhotos() {
  document.querySelectorAll(".purchase-photo").forEach(async panel => {
    try {
      const photo = await PWPurchasePhotos.get(purchasePhotoKey(panel));
      if (panel.isConnected && photo) showPurchasePhoto(panel, photo);
    } catch (error) {
      if (panel.isConnected) panel.querySelector('[role="status"]').textContent = "Could not read saved photos.";
    }
  });
}

async function changePurchasePhoto(panel, file) {
  const status = panel.querySelector('[role="status"]');
  const error = photoProblem(file);
  if (error) {
    status.textContent = error;
    return;
  }
  const key = purchasePhotoKey(panel);
  const controls = panel.querySelectorAll("input, button");
  controls.forEach(control => { control.disabled = true; });
  try {
    if (file) await PWPurchasePhotos.put(key, file);
    else await PWPurchasePhotos.remove(key);
    if (!panel.isConnected) return;
    document.querySelectorAll(".purchase-photo").forEach(candidate => {
      if (candidate.dataset.basket === panel.dataset.basket && candidate.dataset.product === panel.dataset.product)
        showPurchasePhoto(candidate, file);
    });
    status.textContent = file ? "Photo saved on this device." : "Photo removed.";
  } catch (error) {
    status.textContent = "Could not save this change. Check browser storage.";
  } finally {
    controls.forEach(control => { control.disabled = false; });
  }
}

function clickShopping(button) {
  const { act, basket, key, status, id } = button.dataset;
  if (act === "shopbasket") {
    S.shopBasket = basket === "drinks" ? "drinks" : "meals";
    S.editList = false;
    render();
  } else if (act === "allshopmeals") {
    const picks = { ...S.settings.shopMealPicks };
    delete picks[S.trip];
    S.settings.shopMealPicks = picks;
    S.pinned = {};
    putSettings();
    render();
  } else if (act === "drinkshopopen") {
    if (!drinkRecipes().some(r => r.id === id)) return true;
    updateDrinkBasket({ ids: [id] });
    go("shop", () => { S.shopBasket = "drinks"; });
  } else if (act === "drinkstatus") {
    if (!drinkBasketRows().some(row => row.key === key) || !["have","bought"].includes(status)) return true;
    const records = { ...separateDrinkBasket().records };
    if (records[key]?.status === status) delete records[key];
    else records[key] = { status };
    updateDrinkBasket({ records });
    keepFocus(() => render(), null, `[data-act=drinkstatus][data-key="${CSS.escape(key)}"][data-status="${status}"]`);
  } else if (act === "drinklog") {
    if (!drinkRecipes().some(r => r.id === id)) return true;
    const day = S.drinkDay || today();
    const log = { ...S.settings.drinkLog?.[id] };
    if (log[day]) delete log[day];
    else log[day] = true;
    S.settings.drinkLog = { ...S.settings.drinkLog, [id]: log };
    putSettings();
    keepFocus(() => render(), null, `[data-act=drinklog][data-id="${CSS.escape(id)}"]`);
  } else if (act === "logdrinks") go("meals");
  else if (act === "drinkreminder") downloadDrinkReminder(id);
  else if (act === "removepurchasephoto") changePurchasePhoto(button.closest(".purchase-photo"), null);
  else return false;
  return true;
}

function changeShopping(input) {
  const { act, key } = input.dataset;
  if (act === "drinkday") {
    if (PWP.validDate(input.value) && input.value <= today()) S.drinkDay = input.value;
    render();
  } else if (act === "drinkbudget" || act === "drinkpaid") {
    const parsed = PW.parseBudget(input.value);
    if (!parsed.ok) { toast("Enter a price from €0 to €100,000"); return true; }
    if (act === "drinkbudget") updateDrinkBasket({ budget: parsed.value });
    else {
      const records = { ...separateDrinkBasket().records };
      if (records[key]?.status !== "bought") return true;
      records[key] = { status: "bought", paid: parsed.value === null ? null : Math.round(parsed.value * 100) };
      updateDrinkBasket({ records });
    }
    setTimeout(() => keepFocus(() => render()), 0);
  } else if (act === "purchasephoto") {
    const file = input.files?.[0];
    if (file) changePurchasePhoto(input.closest(".purchase-photo"), file);
    input.value = "";
  } else if (act === "importdrinks") {
    const file = input.files?.[0];
    if (file) importDrinks(file);
    input.value = "";
  } else return false;
  return true;
}

function submitShopping(form) {
  const type = form.dataset.form;
  if (type !== "shopmeals" && type !== "drinkbasket") return false;
  const values = new FormData(form);
  if (type === "shopmeals") {
    const selected = values.getAll("meal");
    const picks = Object.values(R()).filter(r => !PWS.isDrink(r) && selected.includes(r.id)).map(r => r.id);
    S.settings.shopMealPicks = { ...S.settings.shopMealPicks, [S.trip]: picks };
    S.pinned = {};
    S.shopFilter = "remaining";
    putSettings();
    render();
    $("#shop-items")?.scrollIntoView({ block: "start" });
  } else {
    const selected = values.getAll("drink");
    const ids = drinkRecipes().filter(r => selected.includes(r.id)).map(r => r.id);
    updateDrinkBasket({ ids, days: values.get("days") === "7" ? 7 : 14, extra: values.has("chia") });
    render();
  }
  return true;
}

async function importDrinks(file) {
  const owner = S.user?.id;
  if (file.size > 200000) { toast("Choose a drinks file under 200 KB."); return; }
  if (S.loading || (S.user && !S.cloud)) { toast("Wait until your account is synced or import in guest mode."); return; }
  try {
    const imported = PWS.readDrinkImport(await file.text());
    if (owner !== S.user?.id || S.loading || (S.user && !S.cloud)) return;
    const current = S.settings.recipes || {};
    const additions = Object.entries(imported).filter(([id]) => !Object.hasOwn(current, id) && !Object.hasOwn(DEF, id));
    if (!additions.length) { toast("These drink recipes are already in this profile."); return; }
    S.settings.recipes = { ...current, ...Object.fromEntries(additions) };
    await putSettings();
    if (owner !== S.user?.id) return;
    go("cooking", () => { S.recipe = null; S.recipeStudio = false; S.editRecipe = null; });
  } catch (error) {
    toast("Could not import this file. Choose a Prepwise drinks file.");
  }
}

function downloadDrinkReminder(id) {
  const recipe = drinkRecipes().find(r => r.id === id);
  const day = $("#drink-reminder-start")?.value;
  if (!recipe || !PWS.validId(id) || !PWP.validDate(day)) { toast("Choose a date for the first reminder"); return; }
  const title = String(recipe.name).replace(/[\\;,\r\n]/g, c => c === "\n" ? "\\n" : c === "\r" ? "" : "\\" + c);
  const stamp = new Date().toISOString().replace(/[-:]|\.\d{3}/g, "");
  const date = day.replace(/-/g, "");
  const calendar = ["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//Prepwise//Drink prep//EN",
    "BEGIN:VEVENT",`UID:${id}-${date}@prepwise`,`DTSTAMP:${stamp}`,`DTSTART:${date}T090000`,
    `RRULE:FREQ=WEEKLY;INTERVAL=${recipe.drink.days / 7}`,`SUMMARY:Prep ${title}`,
    "BEGIN:VALARM","ACTION:DISPLAY","DESCRIPTION:Prepare your next batch","TRIGGER:-PT0M","END:VALARM","END:VEVENT","END:VCALENDAR"].join("\r\n");
  downloadCalendar(calendar, "prepwise-drink-reminder.ics");
}
