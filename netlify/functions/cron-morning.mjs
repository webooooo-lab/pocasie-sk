// Scheduled funkcia - rano (predpoved na DNES)
// Bezi 5:00 UTC (CEST=7:00) a 6:00 UTC (CET=7:00) - duplikaty sa preskocia
import { generateAndSaveArticle } from "./lib.mjs";

export default async () => {
  try {
    const r = await generateAndSaveArticle("morning");
    console.log("[cron-morning]", JSON.stringify(r));
    return new Response(JSON.stringify(r), { status: 200, headers: { "Content-Type":"application/json" } });
  } catch (e) {
    console.error("[cron-morning] ERROR:", e.message);
    return new Response(JSON.stringify({ status:"error", message:e.message }), { status: 500, headers: { "Content-Type":"application/json" } });
  }
};

export const config = {
  schedule: "0 5,6 * * *"
};
