import type { Mood } from "./atmosphere";
export type Style = "victorian" | "brick" | "glass" | "eaves";
export interface District {
  name: string;
  line: string;
  mood: Mood;
  styles: Style[];
  walls: string[];
  trim: string;
  roofs: string[];
  signs: string[];
}
/** One per block, then round again (taller each time). */
export const DISTRICTS: District[] = [
  {
    name: "SOMA",
    line: "Sixteen startups. Zero revenue.",
    mood: "golden",
    styles: ["brick", "victorian", "glass", "brick"],
    walls: ["#ff8f78", "#56b4e8", "#ffc93f", "#6fcf7f", "#ff9f4a", "#3fc7b8", "#b98cf5"],
    trim: "#fff4dc",
    roofs: ["#c9503f", "#3f6f86", "#7a5a9a"],
    signs: ["STEALTH MODE", "PRE-REVENUE", "$18 TOAST", "NOW HIRING AI", "WE PIVOTED", "SERIES F"],
  },
  {
    name: "CHINATOWN",
    line: "Lanterns on. Lights out.",
    mood: "dusk",
    styles: ["eaves", "eaves", "brick"],
    walls: ["#e8503f", "#f2b441", "#2fa58c", "#f07f5a", "#d9455f"],
    trim: "#ffe2a0",
    roofs: ["#1f7a68", "#a8302c", "#2f5f8f"],
    signs: ["DUMPLINGS", "TEA HOUSE", "GRANT AVE", "NOODLES 24H", "FORTUNES"],
  },
  {
    name: "THE MISSION",
    line: "The burritos were load-bearing.",
    mood: "night",
    styles: ["brick", "victorian", "brick"],
    walls: ["#ff5f8f", "#26b7d9", "#ffd23f", "#8f5fe8", "#ff7f3f", "#3fd08f"],
    trim: "#fff0d8",
    roofs: ["#4a3f7a", "#d9455f", "#1f6f8f"],
    signs: ["TAQUERIA", "OPEN LATE", "LUCHA!", "VINYL", "EL FAROLITO-ISH"],
  },
  {
    name: "PAINTED LADIES",
    line: "Karl the Fog would like a word.",
    mood: "fog",
    styles: ["victorian"],
    walls: ["#f29ab0", "#7fc4e8", "#f7d774", "#9fdcae", "#c4a5f0", "#f5b07f"],
    trim: "#ffffff",
    roofs: ["#5a6f8a", "#a5566a", "#4f7a70"],
    signs: ["FULL HOUSE", "RENT: YES", "HISTORIC"],
  },
  {
    name: "FINANCIAL DISTRICT",
    line: "Too big to fail. Watch.",
    mood: "day",
    styles: ["glass", "glass", "brick"],
    walls: ["#4fa3d9", "#5fc2c9", "#7f9fe8", "#e8c98f", "#8fd0e8"],
    trim: "#f4f8ff",
    roofs: ["#3f5f7f", "#6f7f8f"],
    signs: ["BANK", "BIGGER BANK", "BURN RATE", "EXIT ONLY"],
  },
];
export const districtFor = (wave: number) => DISTRICTS[(wave - 1) % DISTRICTS.length];
