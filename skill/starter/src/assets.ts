// Written by `npm run add`. Do not edit by hand. Sizes in metres.
export interface ModelInfo { file: string; name: string; alpha?: Record<string, string>; own?: boolean }
export interface TextureInfo { name: string; size: [number, number]; own?: boolean }
export const MODELS: Record<string, ModelInfo> = {}
export const TEXTURES: Record<string, TextureInfo> = {}
export const SKIES: Record<string, { name: string }> = {}
export interface ArtInfo { form: string; w: number; h: number; v: string }
export const ART: Record<string, ArtInfo> = {}
