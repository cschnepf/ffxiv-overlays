import type { Cooldown, JobRotation, Stage, Upkeep } from './rotation';

const cooldown = (actionIds: number[], ...stages: [level: number, name: string, recastSec: number, charges?: number][]): Cooldown => ({
  actionIds,
  stages: stages.map(([level, name, recastSec, charges]): Stage => ({ level, name, recastSec, charges })),
});
const buff = (level: number, name: string, ...statusIds: number[]): Upkeep => ({ level, name, statusIds });
const onEnemy = (level: number, name: string, ...statusIds: number[]): Upkeep => ({ level, name, statusIds, onEnemy: true });

// Ids, levels, recasts and charges come from the game data; run scripts/check-rotation-table.ts after a patch.
export const rotationTable: Record<number, JobRotation> = {
  19: {
    upkeep: [],
    cooldowns: [
      cooldown([20], [2, 'Fight or Flight', 60]),
      cooldown([7383, 36921], [68, 'Requiescat', 60], [96, 'Imperator', 60]),
      cooldown([29, 25747], [30, 'Spirits Within', 30], [86, 'Expiacion', 30]),
      cooldown([23], [50, 'Circle of Scorn', 30]),
      cooldown([16461], [66, 'Intervene', 30, 2]),
    ],
  },
  20: {
    upkeep: [],
    cooldowns: [
      cooldown([7395], [68, 'Riddle of Fire', 60]),
      cooldown([7396], [70, 'Brotherhood', 120]),
      cooldown([69], [50, 'Perfect Balance', 40, 2]),
      cooldown([25766], [72, 'Riddle of Wind', 90]),
    ],
  },
  21: {
    upkeep: [buff(50, "Storm's Eye buff", 2677)],
    cooldowns: [
      cooldown([38, 7389], [6, 'Berserk', 60], [70, 'Inner Release', 60]),
      cooldown([52], [50, 'Infuriate', 60, 2]),
      cooldown([7387, 25752], [64, 'Upheaval', 30]),
      cooldown([7386], [62, 'Onslaught', 30, 2], [88, 'Onslaught', 30, 3]),
    ],
  },
  22: {
    upkeep: [buff(18, 'Disembowel buff', 2720), onEnemy(50, 'Chaos Thrust bleed', 118, 2719)],
    cooldowns: [
      cooldown([85], [30, 'Lance Charge', 60]),
      cooldown([3557], [52, 'Battle Litany', 120]),
      cooldown([83], [6, 'Life Surge', 40], [88, 'Life Surge', 40, 2]),
      cooldown([92, 16478], [30, 'Jump', 30], [74, 'High Jump', 30]),
      cooldown([3555], [60, 'Geirskogul', 60]),
      cooldown([96], [50, 'Dragonfire Dive', 120]),
    ],
  },
  23: {
    upkeep: [onEnemy(6, 'Venomous Bite', 124, 1200), onEnemy(30, 'Windbite', 129, 1201)],
    cooldowns: [
      cooldown([101], [4, 'Raging Strikes', 120]),
      cooldown([118], [50, 'Battle Voice', 120]),
      cooldown([25785], [90, 'Radiant Finale', 110]),
      cooldown([107], [38, 'Barrage', 120]),
      cooldown([3559], [52, "Wanderer's Minuet", 120]),
      cooldown([114], [30, "Mage's Ballad", 120]),
      cooldown([116], [40, "Army's Paeon", 120]),
      cooldown([3558], [54, 'Empyreal Arrow', 15]),
      cooldown([3562], [60, 'Sidewinder', 60]),
      cooldown([110, 117, 36975], [12, 'Bloodletter', 15, 2], [84, 'Bloodletter', 15, 3], [92, 'Heartbreak Shot', 15, 3]),
    ],
  },
  24: {
    upkeep: [onEnemy(4, 'Aero', 143, 144, 1871)],
    cooldowns: [cooldown([136], [30, 'Presence of Mind', 120]), cooldown([3571], [56, 'Assize', 40])],
  },
  25: {
    upkeep: [onEnemy(6, 'Thunder', 161, 162, 163, 1210, 3871, 3872)],
    cooldowns: [
      cooldown([3573], [52, 'Ley Lines', 120, 2]),
      cooldown([158], [30, 'Manafont', 120], [84, 'Manafont', 100]),
      cooldown([25796], [86, 'Amplifier', 120]),
    ],
  },
  27: {
    upkeep: [],
    cooldowns: [
      cooldown([25800, 3581, 7427, 25831, 36992], [6, 'Aethercharge', 60], [58, 'Dreadwyrm Trance', 60], [70, 'Summon Bahamut', 60]),
      cooldown([25801], [66, 'Searing Light', 120]),
      cooldown([16508, 16510], [10, 'Energy Drain', 60]),
    ],
  },
  28: {
    upkeep: [onEnemy(2, 'Bio', 179, 189, 1895)],
    cooldowns: [cooldown([7436], [66, 'Chain Stratagem', 120]), cooldown([166], [45, 'Aetherflow', 60])],
  },
  30: {
    upkeep: [],
    cooldowns: [
      cooldown([2258, 36958], [18, 'Trick Attack', 60], [92, "Kunai's Bane", 60]),
      cooldown([2248, 36957], [15, 'Mug', 120], [66, 'Dokumori', 120]),
      cooldown([2264], [50, 'Kassatsu', 60]),
      cooldown([2246, 3566], [40, 'Assassinate', 60], [56, 'Dream Within a Dream', 60]),
      cooldown([7403], [70, 'Ten Chi Jin', 120]),
      cooldown([16493], [80, 'Bunshin', 90]),
    ],
  },
  31: {
    upkeep: [],
    cooldowns: [
      cooldown([2878], [45, 'Wildfire', 120]),
      cooldown([7414], [66, 'Barrel Stabilizer', 120]),
      cooldown([2876], [10, 'Reassemble', 55], [84, 'Reassemble', 55, 2]),
      cooldown([16498, 16499], [58, 'Drill', 20], [94, 'Drill', 20, 2]),
      cooldown([2872, 16500], [4, 'Hot Shot', 40], [76, 'Air Anchor', 40]),
      cooldown([25788], [90, 'Chain Saw', 60]),
      cooldown([2874, 36979], [15, 'Gauss Round', 30, 2], [74, 'Gauss Round', 30, 3], [92, 'Double Check', 30, 3]),
      cooldown([2890, 36980], [50, 'Ricochet', 30, 2], [74, 'Ricochet', 30, 3], [92, 'Checkmate', 30, 3]),
    ],
  },
  32: {
    upkeep: [],
    cooldowns: [
      cooldown([3625, 7390], [35, 'Blood Weapon', 60], [68, 'Delirium', 60]),
      cooldown([16472], [80, 'Living Shadow', 120]),
      cooldown([25757], [90, 'Shadowbringer', 60, 2]),
      cooldown([3641, 3643], [56, 'Abyssal Drain', 60], [60, 'Carve and Spit', 60]),
      cooldown([3639], [52, 'Salted Earth', 90]),
    ],
  },
  33: {
    upkeep: [onEnemy(4, 'Combust', 838, 843, 1881)],
    cooldowns: [
      cooldown([16552], [50, 'Divination', 120]),
      cooldown([7439], [62, 'Earthly Star', 60]),
      cooldown([37017, 37018], [30, 'Draw', 55]),
    ],
  },
  34: {
    upkeep: [buff(4, 'Jinpu buff', 1298), buff(18, 'Shifu buff', 1299), onEnemy(30, 'Higanbana', 1228)],
    cooldowns: [
      cooldown([7499], [50, 'Meikyo Shisui', 55], [76, 'Meikyo Shisui', 55, 2]),
      cooldown([16482], [68, 'Ikishoten', 120]),
      cooldown([7496, 16481], [70, 'Guren', 120], [72, 'Senei', 120], [94, 'Senei', 60]),
    ],
  },
  35: {
    upkeep: [],
    cooldowns: [
      cooldown([7520], [58, 'Embolden', 120]),
      cooldown([7521], [60, 'Manafication', 110]),
      cooldown([7517], [45, 'Fleche', 25]),
      cooldown([7519], [56, 'Contre Sixte', 45], [74, 'Contre Sixte', 35]),
      cooldown([7518], [50, 'Acceleration', 55], [88, 'Acceleration', 55, 2]),
      cooldown([7506], [6, 'Corps-a-corps', 35, 2]),
      cooldown([16527, 7515], [40, 'Engagement', 35, 2]),
    ],
  },
  37: {
    upkeep: [],
    cooldowns: [
      cooldown([16138], [2, 'No Mercy', 60]),
      cooldown([16144, 16165], [18, 'Danger Zone', 30], [80, 'Blasting Zone', 30]),
      cooldown([16146], [60, 'Gnashing Fang', 30, 2]),
      cooldown([16159], [62, 'Bow Shock', 60]),
      cooldown([16164], [76, 'Bloodfest', 60]),
      cooldown([25760], [90, 'Double Down', 60]),
    ],
  },
  38: {
    upkeep: [],
    cooldowns: [
      cooldown([15998], [70, 'Technical Step', 120]),
      cooldown([16011], [62, 'Devilment', 120]),
      cooldown([16013], [72, 'Flourish', 60]),
      cooldown([15997], [15, 'Standard Step', 30]),
    ],
  },
  39: {
    upkeep: [onEnemy(10, 'Shadow of Death', 2586)],
    cooldowns: [
      cooldown([24405], [72, 'Arcane Circle', 120]),
      cooldown([24393], [76, 'Gluttony', 60]),
      cooldown([24380, 24381], [60, 'Soul Slice', 30], [78, 'Soul Slice', 30, 2]),
    ],
  },
  40: {
    upkeep: [onEnemy(30, 'Eukrasian Dosis', 2614, 2615, 2616, 3897)],
    cooldowns: [cooldown([24289, 24307, 24313], [26, 'Phlegma', 40, 2]), cooldown([37033], [92, 'Psyche', 60])],
  },
  41: {
    upkeep: [buff(5, "Hunter's Sting buff", 3668), buff(20, "Swiftskin's Sting buff", 3669)],
    cooldowns: [cooldown([34620, 34623], [65, 'Vicewinder', 40, 2]), cooldown([34647], [86, "Serpent's Ire", 120])],
  },
  42: {
    upkeep: [],
    cooldowns: [
      cooldown([35349, 34675], [70, 'Starry Muse', 120]),
      cooldown([35348, 34674], [50, 'Striking Muse', 60], [86, 'Striking Muse', 60, 2]),
      cooldown([35347, 34670, 34671, 34672, 34673], [30, 'Living Muse', 40, 2], [96, 'Living Muse', 40, 3]),
      cooldown([34676, 34677], [30, 'Mog of the Ages', 30]),
    ],
  },
};
