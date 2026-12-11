import type { ComponentProps, JSX } from "react";

export function HealthMeter(
  props: Omit<ComponentProps<"meter">, "className">,
): JSX.Element {
  return (
    <meter
      {...props}
      className="block h-2.5 w-full appearance-none overflow-hidden rounded-full border-0 bg-(--health-track) [&::-moz-meter-bar]:rounded-full [&::-moz-meter-bar]:bg-health-fill [&::-webkit-meter-bar]:h-2.5 [&::-webkit-meter-bar]:rounded-full [&::-webkit-meter-bar]:border-0 [&::-webkit-meter-bar]:bg-transparent [&::-webkit-meter-optimum-value]:rounded-full [&::-webkit-meter-optimum-value]:bg-health-fill"
    />
  );
}
