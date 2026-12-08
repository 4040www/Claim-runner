/** Years with data, oldest first. ClaimRunner started 1 March 2025; 2024 is the manual baseline. */
export const YEARS = [2024, 2025, 2026] as const;
export const CURRENT_YEAR = 2026;
export const CURRENT_QUARTER = 4;
export const QUARTERS = [1, 2, 3, 4] as const;
export const YEAR_COOKIE = "cr_year";
/** Records start in July 2024 and run to today. */
export const DATA_START = { year: 2024, quarter: 3 };
export const hasData = (y: number, q: number) =>
  !(y === DATA_START.year && q < DATA_START.quarter) && !(y === CURRENT_YEAR && q > CURRENT_QUARTER);
export const YEAR_SPAN: Record<number, string> = { 2024: "Jul – Dec", 2026: "to 8 Dec" };

export const quarterOf = (d: string) => Math.ceil(Number(d.slice(5, 7)) / 3);
export const inYear = (d: string | null | undefined, y: number) => !!d && d.startsWith(String(y));
export const inQuarter = (d: string | null | undefined, y: number, q: number) => inYear(d, y) && quarterOf(d!) === q;
export const QUARTER_MONTHS: Record<number, string> = { 1: "Jan – Mar", 2: "Apr – Jun", 3: "Jul – Sep", 4: "Oct – Dec" };

/** Fixed colour per year so a year keeps its colour whichever years are compared. */
export const YEAR_COLOR: Record<number, string> = { 2024: "var(--series-2)", 2025: "var(--series-3)", 2026: "var(--series-1)" };
