import { StrategyLab } from "@/components/strategy-lab";

type HomeProps = {
  searchParams?: Promise<{
    tab?: string | string[];
  }>;
};

export default async function Home({ searchParams }: HomeProps) {
  const resolvedSearchParams = searchParams ? await searchParams : undefined;
  const requestedTab = resolvedSearchParams?.tab;
  const normalizedRequestedTab = Array.isArray(requestedTab) ? requestedTab[0] : requestedTab;
  const initialTab =
    normalizedRequestedTab === "train"
      ? "train"
      : normalizedRequestedTab === "practice"
      ? "practice"
      : normalizedRequestedTab === "settings"
        ? "settings"
        : "explore";

  return <StrategyLab initialTab={initialTab} />;
}
