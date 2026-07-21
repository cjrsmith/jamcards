import type { ChallengeMode } from "@/types";

export const tinyChallengeMode = {
  id: "tiny-challenge",
  name: "Tiny Challenge",
  description: "Draw one small, finishable game brief from the core MVP categories.",
  draws: [
    {
      category: "scope",
      count: 1,
      allowedDifficulties: ["easy"],
    },
    {
      category: "interaction",
      count: 1,
      allowedDifficulties: ["easy"],
    },
    {
      category: "visual",
      count: 1,
      allowedDifficulties: ["easy"],
    },
    {
      category: "time",
      count: 1,
      allowedDifficulties: ["easy"],
    },
  ],
} satisfies ChallengeMode;

export const challengeModes = [tinyChallengeMode] satisfies ChallengeMode[];

