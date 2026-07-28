export type CardDifficulty = "easy" | "medium" | "hard";

export type CardCategory =
  | "scope"
  | "interaction"
  | "visual"
  | "structure"
  | "theme"
  | "design-lens"
  | "audio"
  | "technology"
  | "time";

export interface CardTimerMetadata {
  durationHours: number;
}

export interface JamCard {
  id: string;
  category: CardCategory;
  title: string;
  description: string;
  difficulty: CardDifficulty;
  tags?: string[];
  conflictsWith?: string[];
  timer?: CardTimerMetadata;
  enabled: boolean;
}

export interface DrawnChallengeCard {
  card: JamCard;
  locked: boolean;
}

export interface ChallengeCardSlot {
  position: number;
  category: CardCategory;
  card: JamCard | null;
  revealed: boolean;
  concealed?: boolean;
}

export interface DiscardedChallengeCard {
  position: number;
  card: JamCard;
}

export interface ChallengeModeDraw {
  category: CardCategory;
  count: number;
  allowedDifficulties?: CardDifficulty[];
}

export interface ChallengeMode {
  id: string;
  name: string;
  description: string;
  rerollsAllowed: number;
  draws: ChallengeModeDraw[];
}

export type ChallengeStatus = "draft" | "current" | "finalised" | "archived";
