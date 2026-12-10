import type { JSX } from "react";
import { DestinationHeader } from "@/components/destination-header.tsx";

export default async function PageHeader({
  params,
  searchParams,
}: PageProps<"/[...path]">): Promise<JSX.Element> {
  const { path } = await params;
  return <DestinationHeader path={path} searchParams={searchParams} />;
}
