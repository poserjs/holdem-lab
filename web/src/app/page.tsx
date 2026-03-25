import { StrategyLab } from "@/components/strategy-lab";

type HomeProps = {
  searchParams?: Promise<{
    tab?: string | string[];
  }>;
};

export default async function Home({ searchParams }: HomeProps) {
  const resolvedSearchParams = searchParams ? await searchParams : undefined;
  const requestedTab = resolvedSearchParams?.tab;
  const initialTab =
    (Array.isArray(requestedTab) ? requestedTab[0] : requestedTab) === "practice"
      ? "practice"
      : "explore";

  return <StrategyLab initialTab={initialTab} />;
}
