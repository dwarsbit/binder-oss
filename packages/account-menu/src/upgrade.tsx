import { createContext, useContext, useState, type ReactNode } from "react";
import { planPath } from "./plans";
import { UpgradeDialog, type UpgradeDialogProps } from "./UpgradeDialog";

/** What a feature asks the upgrade dialog to show: the plan it needs, its name and what it does. */
export type UpgradeOffer = Omit<
  UpgradeDialogProps,
  "onChoose" | "onClose" | "openLink" | "pricingUrl" | "translator"
>;

const Offer = createContext<((offer: UpgradeOffer) => void) | null>(null);
const Plan = createContext<string | null>(null);

/**
 * Lets any part of an app open the upgrade dialog with `useUpgrade`. Get Plus or Get Pro calls
 * `onUpgrade` with the account page's path and the choice in it.
 */
export function UpgradeProvider({
  onUpgrade,
  openLink,
  plan = null,
  children,
}: {
  /**
   * Opens the account page at this path, as the account menu's onUpgrade does. None while
   * signed out: then there is no dialog, and features keep asking to sign in.
   */
  onUpgrade: ((path: string) => void) | null;
  /** Opens a web address in the browser; the desktop apps pass theirs. */
  openLink?: (url: string) => void;
  /** The account's plan, free, plus or pro, for features that offer Pro once Plus runs out. */
  plan?: string | null;
  children: ReactNode;
}) {
  const [offer, setOffer] = useState<UpgradeOffer | null>(null);
  return (
    <Offer.Provider value={onUpgrade ? setOffer : null}>
      <Plan.Provider value={plan}>{children}</Plan.Provider>
      {offer && onUpgrade && (
        <UpgradeDialog
          {...offer}
          openLink={openLink}
          onClose={() => setOffer(null)}
          onChoose={(choice) => {
            setOffer(null);
            onUpgrade(planPath(choice));
          }}
        />
      )}
    </Offer.Provider>
  );
}

/** Opens the upgrade dialog; null outside an UpgradeProvider, where a feature keeps its own link. */
export function useUpgrade(): ((offer: UpgradeOffer) => void) | null {
  return useContext(Offer);
}

/** The account's plan as the UpgradeProvider has it; null outside one or when not known. */
export function useAccountPlan(): string | null {
  return useContext(Plan);
}
