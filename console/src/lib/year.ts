import "server-only";
import { cookies } from "next/headers";
import { CURRENT_YEAR, YEAR_COOKIE, YEARS } from "@/lib/period";

/** The year picked in the header. Stored in a cookie so it follows the user across sections. */
export async function getYear(): Promise<number> {
  const v = Number((await cookies()).get(YEAR_COOKIE)?.value);
  return (YEARS as readonly number[]).includes(v) ? v : CURRENT_YEAR;
}
