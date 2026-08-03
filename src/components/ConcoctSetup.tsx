"use client";

import { useState } from "react";
import { DeckStackArtwork } from "@/components/DeckStackArtwork";
import { categoryLabels } from "@/data/cardCategories";
import { defaultRecipe, getRecipeById, recipes } from "@/data/recipes";
import { getChallengeSlotCategories } from "@/lib/challenge";

interface ConcoctSetupProps {
  disabled: boolean;
  onDeal: (recipeId: string, title: string) => void;
}

export function ConcoctSetup({ disabled, onDeal }: ConcoctSetupProps) {
  const [selectedRecipeId, setSelectedRecipeId] = useState(defaultRecipe.id);
  const [choosing, setChoosing] = useState(true);
  const [title, setTitle] = useState("");
  const selectedRecipe = getRecipeById(selectedRecipeId) ?? defaultRecipe;
  const categories = getChallengeSlotCategories(selectedRecipe);

  if (choosing) {
    return (
      <div className="concoct-setup">
        <fieldset className="recipe-picker" disabled={disabled}>
          <legend>Choose a Recipe</legend>
          <div className="recipe-options">
            {recipes.map((recipe) => {
              const recipeCategories = getChallengeSlotCategories(recipe);

              return (
                <label className="recipe-option" key={recipe.id}>
                  <input
                    id={`recipe-${recipe.id}`}
                    type="radio"
                    name="recipe"
                    value={recipe.id}
                    checked={selectedRecipeId === recipe.id}
                    onChange={() => setSelectedRecipeId(recipe.id)}
                  />
                  <span className="recipe-option-content">
                    <strong>{recipe.name}</strong>
                    <span className="recipe-mini-decks" data-dense={recipeCategories.length > 4 || undefined}>
                      {recipeCategories.map((category, position) => (
                        <span className="recipe-mini-deck" key={`${category}-${position}`}>
                          <DeckStackArtwork category={category} compact />
                          <small>{categoryLabels[category]}</small>
                        </span>
                      ))}
                    </span>
                    <span>{recipeCategories.length} cards · {recipe.rerollsAllowed} discards</span>
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>
        <button
          className="primary-action"
          type="button"
          disabled={disabled}
          onClick={() => {
            setChoosing(false);
            window.requestAnimationFrame(() => document.getElementById("jam-name")?.focus());
          }}
        >
          Use {selectedRecipe.name}
        </button>
      </div>
    );
  }

  return (
    <div className="concoct-setup selected-recipe">
      <div className="selected-recipe-heading">
        <div>
          <span>Recipe</span>
          <strong>{selectedRecipe.name}</strong>
        </div>
        <button
          className="text-action"
          type="button"
          disabled={disabled}
          onClick={() => {
            setChoosing(true);
            window.requestAnimationFrame(() => document.getElementById(`recipe-${selectedRecipe.id}`)?.focus());
          }}
        >
          Change
        </button>
      </div>
      <div className="selected-recipe-decks" aria-label={`${selectedRecipe.name} decks`}>
        {categories.map((category, position) => (
          <span key={`${category}-${position}`}>{categoryLabels[category]}</span>
        ))}
      </div>
      <label className="jam-name-field">
        <span>Jam name <small>(optional)</small></span>
        <input
          id="jam-name"
          type="text"
          value={title}
          maxLength={80}
          placeholder={selectedRecipe.name}
          disabled={disabled}
          onChange={(event) => setTitle(event.target.value)}
        />
      </label>
      <button
        className="primary-action"
        id="deal-jam-button"
        type="button"
        disabled={disabled}
        onClick={() => onDeal(selectedRecipe.id, title)}
      >
        {disabled ? "Dealing..." : "Deal"}
      </button>
    </div>
  );
}
