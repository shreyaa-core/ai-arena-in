import type { AnimationState, SquadTeam, Vec3 } from "../core/types.ts";
import type { WeaponRuntimeState } from "../weapons/index.ts";

export interface OperatorDescriptor {
  id: string;
  alias: string;
  archetype: string;
  avatarTop: string;
  armorId: string;
  scopeId: string;
  squadTeam: SquadTeam;
}

export interface CharacterEntity {
  descriptor: OperatorDescriptor;
  position: Vec3;
  velocity: Vec3;
  rotY: number;
  hp: number;
  shield: number;
  alive: boolean;
  animState: AnimationState;
  weapon: WeaponRuntimeState;
}

export * from "./CharacterEquipment.ts";
export * from "./CharacterController.ts";
export * from "./CharacterModel.tsx";
