import type { JSX } from "react";
import { DestinationHeader } from "@/components/destination-header.tsx";

export default function HomeHeader({
  searchParams,
}: PageProps<"/">): JSX.Element {
  return <DestinationHeader path={[]} searchParams={searchParams} />;
}
