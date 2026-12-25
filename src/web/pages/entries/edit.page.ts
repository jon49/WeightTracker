import html from "html-template-tag-stream";
import type { Actions, Page } from "@jon49/web/app/page.js";
import { replace } from "@jon49/web/app/dom.js";
import { navigate } from "@jon49/web/app/router.js";
import {
  createDateString,
  createPositiveNumber,
  createPositiveWholeNumber,
  createStringInfinity,
  createTimeString,
  maybe,
  reject,
} from "@jon49/sw/validation.js";
import { validateObject } from "promise-validation";
import * as db from "../../data/db.js";
import type { WeightData } from "../../data/db.js";
import { cleanWeightData, dateToString, round } from "../../js/utils.js";
import "../../js/elastic-textarea.js";

const dateValidator = {
  date: createDateString("Date"),
};

const queryDateValidator = {
  date: maybe(dateValidator.date),
};

async function render(query: any) {
  let { date } = await validateObject(query, queryDateValidator);
  if (!date) {
    let d = new Date();
    // If it's after 8 PM then set to the next day
    if (d.getHours() >= 20) {
      d.setDate(d.getDate() + 1);
    }
    date = dateToString(d);
  }
  let data = (await db.get<WeightData | undefined>(date)) ?? <WeightData>{ date };

  return html`
<h2>Edit Entry</h2>
<form _change=openDate>
    <label>Date
    <input name=date type=date required value="${date}"></label>
</form>

${getEntryForm(data)}
`;
}

function getEntryForm(o: WeightData) {
  cleanWeightData(o);
  let { date, bedtime, sleep, weight, waist, comments, _rev } = o;
  return html`

<form id=entryForm _change=save _submit=save>

<input name=date type=hidden value=${date}>
<input name=_rev type=hidden value=${_rev}>

<div class="grid">
${wakeUpView(bedtime, sleep)}
${bedtimeView(bedtime)}
</div>

<div class="grid">
    <label>Weight
    <input name=weight type=number step=any value="${weight}"></label>
    <label>Waist Size (cm)
        <input name=waist type=number step=any value="${waist}">
    </label>
</div>

<button hidden></button>

<label>Comment
    <elastic-textarea>
        <textarea name=comments>${comments}</textarea>
    </elastic-textarea>
</label>
</form>`;
}

// The Wake Up button and the Hours Slept field share the id wakeUp, and the
// Bedtime button and field share bedtime, so replace() can swap one for the
// other. There's no wakeUp before bedtime.
function wakeUpView(bedtime: string | undefined, sleep: number | undefined) {
  return !bedtime
    ? null
    : !sleep
      ? html`
          <button id="wakeUp" type="button" class="h-fit-content self-center" _click="wakeUp">Wake Up</button>
        `
      : html`
        <label id=wakeUp>Hours Slept
            <input name=sleep type=number step=any value="${sleep}">
        </label>`;
}

function bedtimeView(bedtime: string | undefined) {
  if (!bedtime) {
    return html`
      <button id=bedtime type="button" _click="startSleep">Bedtime</button>
    `;
  }
  return html`
    <label id=bedtime class="grid-row-1">Bedtime${bedtime?.endsWith("M") ? ` (${bedtime})` : ""}
        <input name=bedtime type=time value="${bedtime}">
    </label>`;
}

// The Bedtime and Wake Up buttons' click is the change, so the field that
// takes the button's place isn't focused: replace() would give the focus to
// the new label of the button's id, and the label to its input.
function replaceUnfocused(...views: unknown[]) {
  (document.activeElement as HTMLElement | null)?.blur();
  return replace(...views);
}

const weightDataValidator = {
  ...dateValidator,
  weight: maybe(createPositiveNumber("Weight")),
  bedtime: maybe(createTimeString("Bedtime")),
  sleep: maybe(createPositiveNumber("Sleep")),
  waist: maybe(createPositiveNumber("Waist")),
  comments: maybe(createStringInfinity("Comments")),
  _rev: createPositiveWholeNumber("Revision"),
};

const actions: Actions = {
  // The date field opens that day.
  openDate({ data }) {
    if (data.date) navigate(`/web/entries/edit?date=${data.date}`);
  },

  // Each field is saved as it changes. The form isn't drawn again, so the
  // field being typed in next keeps its place.
  async save({ data }) {
    let o = await validateObject(data, weightDataValidator);

    cleanWeightData(o);

    await db.set(o.date, o);
    let shouldSyncUserSettings = { sync: false };
    await db.update(
      "user-settings",
      (settings) => {
        const earliestDate = settings?.earliestDate;
        // Dates are YYYY-MM-DD, so they compare as strings.
        if (earliestDate && earliestDate <= o.date) return settings;
        shouldSyncUserSettings.sync = true;
        // New settings need a _rev, or db.update will not mark them for sync.
        return { ...settings, _rev: settings?._rev ?? 0, earliestDate: o.date };
      },
      shouldSyncUserSettings,
    );

    // A cleared bedtime or hours slept brings back its button (with no
    // bedtime, the hours slept go too: cleanWeightData). Only the empty ones
    // are drawn again, so a field that's kept keeps its focus.
    let views = [];
    if (!o.bedtime) views.push(bedtimeView(o.bedtime));
    if (!o.sleep)
      views.push(wakeUpView(o.bedtime, o.sleep) ?? html`<template id=wakeUp></template>`);
    if (views.length) await replace(...views);

    return "Saved!";
  },

  async startSleep({ data }) {
    let { date } = await validateObject(data, dateValidator);
    let now = new Date().toTimeString().slice(0, 5);
    date ??= dateToString(new Date());
    let dbData = await db.get<WeightData | undefined>(date);
    if (!dbData) {
      dbData = { date, _rev: 0 };
    }
    dbData.bedtime = now;
    cleanWeightData(dbData);
    await db.set(dbData.date, dbData);
    await replaceUnfocused(getEntryForm(dbData));
  },

  async wakeUp({ data }) {
    let { date } = await validateObject(data, dateValidator);
    let o = await db.get<WeightData | undefined>(date);
    if (!o) {
      return reject("No data found for this date");
    }
    let wakeUpTime = new Date().toTimeString().slice(0, 5);
    if (o.bedtime) {
      const minutes = (time: string) => +time.slice(0, 2) * 60 + +time.slice(3, 5);
      let slept = minutes(wakeUpTime) - minutes(o.bedtime);
      // Woke up the next day. (Comparing whole minutes, not just hours, so
      // going to bed at 23:40 and waking at 23:20 is not negative.)
      if (slept < 0) slept += 24 * 60;
      o.sleep = round(slept / 60, 2);
    }
    cleanWeightData(o);
    await db.set(o.date, o);
    await replaceUnfocused(getEntryForm(o));
  },
};

export default {
  async render({ query }) {
    return { title: "Edit Entry", main: await render(query) };
  },
  actions,
} satisfies Page;
