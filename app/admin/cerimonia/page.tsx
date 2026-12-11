import { redirect } from "next/navigation";
import { isAdmin } from "@/lib/auth";
import { customSoundUrls, getResults, getSettings } from "@/lib/data";
import Ceremony from "./Ceremony";

export const dynamic = "force-dynamic";

export default async function CerimoniaPage() {
  if (!(await isAdmin())) redirect("/admin");
  const [{ phase }, results, sounds] = await Promise.all([getSettings(), getResults(), customSoundUrls()]);
  if ((phase !== "encerrado" && phase !== "revelado") || !results) redirect("/admin");
  return <Ceremony results={results.categories} stats={results.stats} sounds={sounds} />;
}
