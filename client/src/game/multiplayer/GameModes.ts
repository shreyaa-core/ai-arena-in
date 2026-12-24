export type PlayableGameMode = "solo" | "squad" | "tdm" | "training";

export interface GameModeOption {
  id: PlayableGameMode;
  label: string;
  maxPlayers: number;
  teamBased: boolean;
  competitiveDamage: boolean;
  description: string;
}

export const GAME_MODE_OPTIONS: readonly GameModeOption[] = [
  {
    id: "solo",
    label: "Solo",
    maxPlayers: 10,
    teamBased: false,
    competitiveDamage: true,
    description: "Individual score and elimination combat.",
  },
  {
    id: "squad",
    label: "Squad",
    maxPlayers: 10,
    teamBased: true,
    competitiveDamage: true,
    description: "Two balanced squads of up to 5 players.",
  },
  {
    id: "tdm",
    label: "Team Deathmatch",
    maxPlayers: 10,
    teamBased: true,
    competitiveDamage: true,
    description: "Team kill target, timer, and fast respawns.",
  },
  {
    id: "training",
    label: "Training",
    maxPlayers: 10,
    teamBased: false,
    competitiveDamage: false,
    description: "No competitive damage. Practice movement & weapons.",
  },
];
