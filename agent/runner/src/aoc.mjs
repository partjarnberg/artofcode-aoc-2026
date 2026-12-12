import { load } from "cheerio";
import TurndownService from "turndown";
import { createHash } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import { config } from "@julstok/shared/rules";
const markdown = new TurndownService({ codeBlockStyle: "fenced" });
export function verifyAccountPage(html, expectedId) {
  const text = load(html)("main").text();
  const id = text.match(/Anonymous User #(\d+)/i)?.[1];
  if (id !== String(expectedId)) throw new Error("aoc_account_not_verified");
}
export function puzzlePage(html) {
  const $ = load(html);
  const puzzles = $("article.day-desc")
    .toArray()
    .map((element) => markdown.turndown($.html(element)));
  const answers = $("p").not("article p")
    .toArray()
    .filter((element) =>
      $(element).text().startsWith("Your puzzle answer was "),
    )
    .map((element) => $(element).find("code").text());
  if (!puzzles.length) throw new Error("puzzle_unavailable_or_session_expired");
  const complete = $("main p, main .day-success")
    .not("article, article *")
    .toArray()
    .some((element) => $(element).text().replace(/\s+/g, " ").trim()
      .startsWith("Both parts of this puzzle are complete!"));
  const partTwoForm = $("form").has('input[name="level"][value="2"]');
  const acceptsPartTwo = partTwoForm.find(
    'input[name="answer"]:not([type]), input[name="answer"][type="text"]',
  ).not("[disabled], [readonly], [hidden]").length > 0;
  return { puzzles, answers, complete, acceptsPartTwo };
}

export function partTwoStatus(day, page) {
  if (!page.answers[0]) return "locked";
  if (page.answers[1]) return "accepted";
  if (page.complete && day === config.lastDay &&
      page.answers.length === 1 && !page.acceptsPartTwo)
    return "complete_without_second_answer";
  if (!page.complete && page.acceptsPartTwo && page.puzzles[1]) return "open";
  return "unconfirmed";
}
export function submissionResult(html) {
  const text = load(html)("article").text();
  if (text.includes("That's the right answer")) return { status: "accepted" };
  if (text.includes("That's not the right answer"))
    return {
      status: "wrong",
      hint: text.includes("too high")
        ? "too high"
        : text.includes("too low")
          ? "too low"
          : "incorrect",
    };
  if (text.includes("You gave an answer too recently")) {
    const minutes = Number(text.match(/(\d+)m/)?.[1] || 0),
      seconds = Number(text.match(/(\d+)s/)?.[1] || 0);
    return {
      status: "wait",
      seconds: Math.max(65, minutes * 60 + seconds + 5),
    };
  }
  if (
    text.includes("You don't seem to be solving the right level") ||
    text.includes("Did you already complete it")
  )
    return { status: "check_page" };
  throw new Error("unrecognized_aoc_response");
}
export class Aoc {
  constructor({ day, session, state, fetcher = fetch }) {
    if (!session || !/^[a-f0-9]+$/i.test(session))
      throw new Error("AOC_SESSION is missing or invalid.");
    Object.assign(this, {
      day,
      session,
      state,
      fetcher,
      lastRequest: 0,
      cachedInput: null,
      page: null,
    });
  }
  async request(suffix = "", answer, settings = false) {
    await sleep(Math.max(0, 2000 - (Date.now() - this.lastRequest)));
    this.lastRequest = Date.now();
    const url = settings
      ? "https://adventofcode.com/2026/settings"
      : `https://adventofcode.com/2026/day/${this.day}${suffix}`;
    const response = await this.fetcher(url, {
      method: answer ? "POST" : "GET",
      redirect: "manual",
      headers: {
        Cookie: `session=${this.session}`,
        "User-Agent": config.userAgent,
        ...(answer
          ? { "Content-Type": "application/x-www-form-urlencoded" }
          : {}),
      },
      body: answer?.toString(),
      signal: AbortSignal.timeout(30000),
    });
    if (!response.ok) {
      if (response.status === 429 || response.status === 503) {
        const raw = response.headers.get("Retry-After");
        const delay = /^\d+$/.test(raw || "")
          ? Number(raw) * 1000
          : Date.parse(raw) - Date.now();
        await this.state(this.day, "cooldown", {
          until:
            Date.now() + Math.min(86400000, Math.max(65000, delay || 900000)),
        });
      }
      throw new Error(`aoc_http_${response.status}`);
    }
    return response.text();
  }
  async verifyAccount(expectedId) {
    verifyAccountPage(await this.request("", undefined, true), expectedId);
  }
  async getPage(refresh = false) {
    if (!this.page || refresh) this.page = puzzlePage(await this.request());
    return this.page;
  }
  async partTwo() {
    let page = await this.getPage();
    if (partTwoStatus(this.day, page) === "unconfirmed")
      page = await this.getPage(true);
    const status = partTwoStatus(this.day, page);
    if (status === "locked" || status === "unconfirmed")
      throw new Error("aoc_completion_uncertain");
    return status;
  }
  async input() {
    if (this.cachedInput === null)
      this.cachedInput = await this.request("/input");
    return this.cachedInput;
  }
  async submit(part, answer) {
    if (part === 2 && (await this.partTwo()) === "complete_without_second_answer")
      return { status: "complete_without_second_answer" };
    const page = await this.getPage();
    if (page.answers[part - 1] !== undefined) {
      if (page.answers[part - 1] !== answer)
        return {
          status: "wrong",
          hint: "Your program differs from the previously accepted answer.",
        };
      await this.state(this.day, "approve", { part });
      return { status: "accepted" };
    }
    const current = await this.state(this.day, "status");
    const delay = Math.max(0, (current.nextSubmissionAt || 0) - Date.now());
    if (delay > 65000) throw new Error("submission_cooldown");
    await sleep(delay);
    const hash = createHash("sha256").update(`${part}:${answer}`).digest("hex");
    await this.state(this.day, "attempt", { part, hash });
    const result = submissionResult(
      await this.request(
        "/answer",
        new URLSearchParams({ level: String(part), answer }),
      ),
    );
    if (result.status === "accepted") {
      await this.state(this.day, "approve", { part });
      await this.getPage(true);
    }
    if (result.status === "wait")
      await this.state(this.day, "cooldown", {
        until: Date.now() + result.seconds * 1000,
      });
    if (result.status === "check_page") {
      const refreshed = await this.getPage(true);
      if (refreshed.answers[part - 1] === answer) {
        await this.state(this.day, "approve", { part });
        return { status: "accepted" };
      }
      throw new Error("aoc_completion_uncertain");
    }
    return result;
  }
}
