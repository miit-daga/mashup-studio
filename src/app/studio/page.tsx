import { StudioApp } from "@/components/studio/studio-app";
import { studio } from "@/content/app-pages";
import { metadataFor } from "@/content/page-data";

export const metadata = metadataFor(studio);

export default function StudioPage() {
  return <StudioApp />;
}
