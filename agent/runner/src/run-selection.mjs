export async function selectRunDays(days, state, improveDay = "none") {
  if (improveDay && improveDay !== "none") {
    if (!/^\d+$/.test(improveDay) || !days.includes(Number(improveDay)))
      throw new Error("Improvement requires a released day in the configured range.");
    const day = Number(improveDay);
    const saved = await state(day, "status");
    if (!saved.published || ![1, 2].every((part) => saved.approved.includes(part)))
      throw new Error("Improvement requires both parts to be accepted and published.");
    return { days: [day], improve: true };
  }
  const pending = [];
  for (const day of days) {
    if ((await state(day, "status")).published)
      console.log(`Day ${day}: already completed and published.`);
    else pending.push(day);
  }
  return { days: pending, improve: false };
}
