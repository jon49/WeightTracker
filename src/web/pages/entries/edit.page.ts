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
${getWakeUp(bedtime, sleep)}
${getBedtime(bedtime)}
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

function getWakeUp(bedtime: string | undefined, sleep: number | undefined) {
  return !bedtime
    ? null
    : !sleep
      ? html`
          <button id="wake-up" type="button" class="h-fit-content self-center" _click="wakeUp">
            Wake Up
          </button>
        `
      : html`
        <label>Hours Slept
            <input id=wake-up-time name=sleep type=number step=any value="${sleep}">
        </label>`;
}

function getBedtime(bedtime: string | undefined) {
  if (!bedtime) {
    return html`
      <button type="button" _click="startSleep">Bedtime</button>
    `;
  }
  return html`
    <label class="grid-row-1">Bedtime${bedtime?.endsWith("M") ? ` (${bedtime})` : ""}
        <input name=bedtime type=time value="${bedtime}">
    </label>`;
}

const weightDataValidator = {
  ...dateValidator,
  weight: maybe(createPositiveNumber("Weight")),
  bedtime: maybe(createTimeString("Bedtime")),
  sleep: maybe(createPositiveNumber("Sleep")),
  waist: maybe(createPositiveNumber("Waist")),
  comments: maybe(createStringInfinity("Comments")),
  wakeUpTime: maybe(createTimeString("Wake Up Time")),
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
    await replace(getEntryForm(dbData));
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
    await replace(getEntryForm(o));
  },
};

export default {
  async render({ query }) {
    return { title: "Edit Entry", main: await render(query) };
  },
  actions,
} satisfies Page;
