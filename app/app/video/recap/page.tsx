import type { Metadata } from "next";
import RecapVideo from "@/components/RecapVideo";

export const metadata: Metadata = {
  title: "חמישה ימים שטלטלו את המשא ומתן",
  robots: { index: false, follow: false },
};

export default function RecapVideoPage() {
  return <RecapVideo />;
}
