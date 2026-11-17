"use client";

import { HomeView } from "@/features/home";
import { DEFAULT_POUCH, EXAMPLE_LOOKS } from "@/mocks/mock-data";

export default function HomePage() {
  return <HomeView examples={{ pouch: DEFAULT_POUCH, looks: EXAMPLE_LOOKS }} />;
}
