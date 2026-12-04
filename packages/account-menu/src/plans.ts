/**
 * The paid plans' prices, the same on the website's pricing page, in the upgrade dialog of every
 * app and on the account page. Stripe charges what its prices say: change both together.
 * No imports, so the website can read it without the menu's dependencies.
 */

export type PaidPlan = "plus" | "pro";
export type PlanInterval = "month" | "year";

export interface PlanPrice {
  month: number;
  year: number;
  /** Plus at the student price; Pro has none. */
  student?: { month: number; year: number };
}

/** In whole euros. A year costs ten months: two months free. */
export const PLAN_PRICES: Record<PaidPlan, PlanPrice> = {
  plus: { month: 10, year: 99, student: { month: 5, year: 49 } },
  pro: { month: 25, year: 249 },
};

/** "€10". */
export const euros = (amount: number): string => `€${amount}`;

/** What someone picked in the upgrade dialog, for the account page to start from. */
export interface UpgradeChoice {
  plan: PaidPlan;
  interval: PlanInterval;
  student: boolean;
}

/** The account page's plan card, with the choice in the address: /account?plan=plus&interval=month#plan. */
export function planPath(choice?: UpgradeChoice): string {
  if (!choice) return "/account#plan";
  const query = new URLSearchParams({ plan: choice.plan, interval: choice.interval });
  if (choice.student && choice.plan === "plus") query.set("student", "1");
  return `/account?${query.toString()}#plan`;
}

/** The choice back from the address; a value this version doesn't know is left out. */
export function readPlanChoice(
  params: Record<string, string | string[] | undefined>,
): Partial<UpgradeChoice> {
  const one = (key: string) => {
    const value = params[key];
    return typeof value === "string" ? value : undefined;
  };
  const choice: Partial<UpgradeChoice> = {};
  const plan = one("plan");
  if (plan === "plus" || plan === "pro") choice.plan = plan;
  const interval = one("interval");
  if (interval === "month" || interval === "year") choice.interval = interval;
  if (one("student") === "1" && choice.plan !== "pro") choice.student = true;
  return choice;
}
