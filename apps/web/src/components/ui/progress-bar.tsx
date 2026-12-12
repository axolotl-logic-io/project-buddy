import type { ComponentProps, JSX } from "react";

type ProgressTone = "primary" | "experience";

const TONES: Readonly<Record<ProgressTone, string>> = {
  primary:
    "bg-primary/15 [&::-moz-progress-bar]:bg-primary [&::-webkit-progress-value]:bg-primary",
  experience:
    "bg-(--experience-track) [&::-moz-progress-bar]:bg-experience [&::-webkit-progress-value]:bg-experience",
};

export function ProgressBar({
  className = "",
  tone = "primary",
  ...props
}: ComponentProps<"progress"> & { readonly tone?: ProgressTone }): JSX.Element {
  return (
    <progress
      {...props}
      className={`block w-full appearance-none overflow-hidden rounded-full border-0 [&::-moz-progress-bar]:rounded-full [&::-webkit-progress-bar]:bg-transparent [&::-webkit-progress-value]:rounded-full ${TONES[tone]} ${className}`}
    />
  );
}
