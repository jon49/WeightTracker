import html from "html-template-tag-stream";
import type { Page } from "@jon49/web/app/page.js";
import { createPositiveNumber, maybe } from "@jon49/sw/validation.js";
import { validateObject } from "promise-validation";
import { get, getMany, type WeightData } from "../data/db.js";
import { cleanWeightData, dateFill, dateToString } from "../js/utils.js";

function rowView(o: WeightData) {
  cleanWeightData(o);
  let { date, weight, bedtime, sleep, waist, comments } = o;
  let c: string[] = comments?.split("\n") ?? [];
  let comment = c.length > 1 ? c.map((x) => html`${x}<br>`) : c.length === 1 ? c[0] : null;

  return html`<tr>
        <td><a href="/web/entries/edit?date=$${date}">$${date}</a></td>
        <td>${weight}</td>
        <td>${cleanBedtime(bedtime)}</td>
        <td>${sleep}</td>
        <td>${waist}</td>
        <td>${comment}</td>
    </tr>`;
}

const entriesValidator = {
  year: maybe(createPositiveNumber("Query Year")),
};

async function render(query: any) {
  let { year } = await validateObject(query, entriesValidator);
  year ??= new Date().getFullYear();
  const years = (await getYears()).map((x) => "" + x);
  // The year's entries, newest first, in one read.
  const values: (WeightData | undefined)[] = await getMany(yearDates(year).reverse());

  return {
    title: `Entries — ${year}`,
    main: html`
<h2 id="top">Entries — ${year}</h2>

<div class="flex gap-10">
    ${years
      .reverse()
      .map((x: string) =>
        x === "" + year ? html`<span>${x}</span>` : html`<a href="/web/entries?year=${x}">${x}</a>`,
      )}
</div>

<div class="overflow-auto">
    <table class=entries>
        <thead><tr><th><span class="char-10">Date</span></th><th>Weight</th><th>Bedtime</th><th>Hours Slept</th><th>Waist (cm)</th><th>Comments</th></tr></thead>
        <tbody>${values.filter((x): x is WeightData => !!x).map(rowView)}</tbody>
    </table>
</div>

<a href="#top" class="back-to-top nc-button" role="button">Back to Top</a>`,
  };
}

function yearDates(year: number): string[] {
  const start = new Date();
  start.setDate(1);
  start.setMonth(0);
  start.setFullYear(year);
  const end = new Date(start);
  end.setMonth(11);
  end.setDate(31);
  return dateFill(start, end);
}

async function getYears(): Promise<number[]> {
  const thisYear = new Date().getFullYear();
  const settings = await get("user-settings");
  const startYearString = +(settings?.earliestDate?.slice(0, 4) ?? dateToString(new Date()));
  const startYear = Number.isNaN(startYearString) ? thisYear : startYearString;
  return [...Array(thisYear - startYear + 1).keys()].map((x) => x + startYear);
}

function cleanBedtime(bedtime: string | undefined) {
  if (!bedtime || bedtime.length !== 5 || bedtime[bedtime.length - 1] === "M") return bedtime;

  let time = new Date(`1970-01-01T${bedtime}`).toLocaleTimeString();
  return html`${time.slice(0, time.lastIndexOf(":"))}&nbsp;${time.slice(-2)}`;
}

export default {
  render: ({ query }) => render(query),
} satisfies Page;
