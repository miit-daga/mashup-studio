import type { ReactNode } from "react";
import { Toaster } from "@/components/glass";

/** The studio's toasts sit above its mix bar; the rest of the site has none. */
export default function StudioLayout({ children }: { readonly children: ReactNode }) {
  return (
    <>
      {children}
      <Toaster />
    </>
  );
}
