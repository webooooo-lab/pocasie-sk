// Scheduled funkcia - poobede (predpoved na ZAJTRA)
// Bezi 14:00 UTC (CEST=16:00) a 15:00 UTC (CET=16:00) - duplikaty sa preskocia
import { generateAndSaveArticle } from "./lib.mjs";

export default async () => {
  try {
    const r = await generateAndSaveArticle("evening");
    console.log("[cron-evening]", JSON.stringify(r));
    return new Response(JSON.stringify(r), { status: 200, headers: { "Content-Type":"application/json" } });
  } catch (e) {
    console.error("[cron-evening] ERROR:", e.message);
    return new Response(JSON.stringify({ status:"error", message:e.message }), { status: 500, headers: { "Content-Type":"application/json" } });
  }
};

export const config = {
  schedule: "0 14,15 * * *"
};
