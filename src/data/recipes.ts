import type { ChallengeMode } from "@/types";

export const recipes = [
  {
    id: "tiny-challenge",
    name: "Tiny Jam",
    description: "A small, finishable Jam built from four core decks.",
    rerollsAllowed: 3,
    draws: [
      { category: "scope", count: 1, allowedDifficulties: ["easy"] },
      { category: "interaction", count: 1, allowedDifficulties: ["easy"] },
      { category: "visual", count: 1, allowedDifficulties: ["easy"] },
      { category: "time", count: 1, allowedDifficulties: ["easy"] },
    ],
  },
  {
    id: "design-jam",
    name: "Design Jam",
    description: "Shape a strong concept through theme, design, and visual constraints.",
    rerollsAllowed: 3,
    draws: [
      { category: "theme", count: 1, allowedDifficulties: ["easy"] },
      { category: "design-lens", count: 1 },
      { category: "visual", count: 1, allowedDifficulties: ["easy"] },
      { category: "time", count: 1, allowedDifficulties: ["easy"] },
    ],
  },
  {
    id: "build-jam",
    name: "Build Jam",
    description: "A systems-focused Jam combining interaction, sound, and technology.",
    rerollsAllowed: 3,
    draws: [
      { category: "scope", count: 1, allowedDifficulties: ["easy"] },
      { category: "interaction", count: 1, allowedDifficulties: ["easy"] },
      { category: "audio", count: 1, allowedDifficulties: ["easy"] },
      { category: "technology", count: 1 },
      { category: "time", count: 1, allowedDifficulties: ["easy"] },
    ],
  },
] satisfies ChallengeMode[];

export const defaultRecipe = recipes[0];
export const tinyChallengeMode = defaultRecipe;

export function getRecipeById(recipeId: string) {
  return recipes.find((recipe) => recipe.id === recipeId) ?? null;
}
