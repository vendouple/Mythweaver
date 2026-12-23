import type { MusicTheme } from "@/lib/campaign/musicTheme";

/**
 * What makes each genre look and sound like itself outside the 3D scenes: its
 * name, its dice and its words. The scenes themselves are in forge/genres.ts
 * and the page colors in themes.css. "none" is used before a genre is known.
 */
export type ThemeKey = MusicTheme | "none";

export type ThemeVisual = {
  key: ThemeKey;
  /** The metal of its dice and the glow of a roll. */
  accentBright: string;
  /** The stone its dice are cut from. */
  dice: { body: string };
  copy: {
    kicker: string;
    join: string;
    reconnect: string;
    /** A hero's thread is woven out after a disconnect timeout. */
    depart: string;
    gathering: string;
    joinGathering: string;
  };
};

export const THEME_VISUALS: Record<ThemeKey, ThemeVisual> = {
  none: {
    key: "none",
    accentBright: "#e6c378",
    dice: { body: "#0d1322" },
    copy: {
      kicker: "The Weaving begins",
      join: "A new hero is woven in",
      reconnect: "A lost thread returns to the loom",
      depart: "A thread slips loose from the loom",
      gathering: "The threads are gathering…",
      joinGathering: "The loom makes room for another…"
    }
  },
  fantasy: {
    key: "fantasy",
    accentBright: "#ffe2a1",
    dice: { body: "#141126" },
    copy: {
      kicker: "The Weaving begins",
      join: "A new hero is woven in",
      reconnect: "A lost thread returns to the loom",
      depart: "A thread slips loose from the loom",
      gathering: "The threads are gathering…",
      joinGathering: "The loom makes room for another…"
    }
  },
  scifi: {
    key: "scifi",
    accentBright: "#a8ecff",
    dice: { body: "#04101c" },
    copy: {
      kicker: "Reality compiles",
      join: "A new signal joins the constellation",
      reconnect: "Signal reacquired — re-syncing",
      depart: "Signal lost — sealing the airlock",
      gathering: "Assembling the starfield…",
      joinGathering: "Docking a new arrival…"
    }
  },
  horror: {
    key: "horror",
    accentBright: "#c9dd8f",
    dice: { body: "#160f0d" },
    copy: {
      kicker: "Something stirs in the dark",
      join: "Another soul wanders in",
      reconnect: "A lost soul claws its way back",
      depart: "The dark swallows a soul whole",
      gathering: "The shadows are knitting together…",
      joinGathering: "The dark makes room…"
    }
  },
  noir: {
    key: "noir",
    accentBright: "#f2e3bb",
    dice: { body: "#0c0d12" },
    copy: {
      kicker: "The case file opens",
      join: "A new face walks into the precinct",
      reconnect: "An old face steps back out of the rain",
      depart: "A silhouette fades into the rain",
      gathering: "Smoke curls under the streetlamp…",
      joinGathering: "Someone new takes a seat in the back…"
    }
  },
  modern: {
    key: "modern",
    accentBright: "#9df2e1",
    dice: { body: "#0a1014" },
    copy: {
      kicker: "The operation goes live",
      join: "A new operative is being briefed",
      reconnect: "Re-establishing the uplink",
      depart: "An asset goes dark — covering their exit",
      gathering: "Assets are moving into position…",
      joinGathering: "Clearing a new asset…"
    }
  },
  western: {
    key: "western",
    accentBright: "#ffd9a0",
    dice: { body: "#170f0a" },
    copy: {
      kicker: "The frontier awakens",
      join: "A stranger rides into town",
      reconnect: "A familiar silhouette returns at dusk",
      depart: "A rider vanishes over the ridge",
      gathering: "Dust rises on the horizon…",
      joinGathering: "Hoofbeats approach the camp…"
    }
  },
  postapoc: {
    key: "postapoc",
    accentBright: "#ffc27a",
    dice: { body: "#141210" },
    copy: {
      kicker: "The old world stirs",
      join: "A survivor crests the ridge",
      reconnect: "A survivor limps back to the fire",
      depart: "A survivor's trail goes cold",
      gathering: "Ash settles over the meeting ground…",
      joinGathering: "Another silhouette against the dust…"
    }
  },
  cyberpunk: {
    key: "cyberpunk",
    // Hot magenta on cold cyan — the neon-and-acid-rain palette.
    accentBright: "#ff9ae0",
    dice: { body: "#0b0416" },
    copy: {
      kicker: "Jacking in",
      join: "A new runner spoofs the door",
      reconnect: "Reconnecting — signal scrubbed clean",
      depart: "A runner flatlines off the grid",
      gathering: "The crew assembles in the sprawl…",
      joinGathering: "Someone new buys into the run…"
    }
  },
  spaceopera: {
    key: "spaceopera",
    // Imperial gold against deep royal blue: grand, ceremonial, vast.
    accentBright: "#fff2c4",
    dice: { body: "#070b1c" },
    copy: {
      kicker: "The fleet makes way",
      join: "A new star joins the formation",
      reconnect: "Comms restored — welcome back aboard",
      depart: "A ship falls out of formation",
      gathering: "The armada gathers at the jump point…",
      joinGathering: "Clearing another ship to dock…"
    }
  },
  gothic: {
    key: "gothic",
    // Blood-wine crimson and cold moonlit silver.
    accentBright: "#e88a9c",
    dice: { body: "#12080f" },
    copy: {
      kicker: "The house opens its doors",
      join: "Another guest is admitted",
      reconnect: "A guest returns from the east wing",
      depart: "A guest is shown out — and not seen again",
      gathering: "The candles are being lit…",
      joinGathering: "Another place is set at the table…"
    }
  },
  urbanfantasy: {
    key: "urbanfantasy",
    // Streetlight sodium against faerie violet — two worlds in one frame.
    accentBright: "#d9bcff",
    dice: { body: "#100b1e" },
    copy: {
      kicker: "The veil thins",
      join: "Another initiate steps through",
      reconnect: "A warded soul finds the door again",
      depart: "The city swallows another name",
      gathering: "Sigils are waking under the streetlights…",
      joinGathering: "The circle widens for one more…"
    }
  },
  steampunk: {
    key: "steampunk",
    // Polished brass and boiler-fire copper, with verdigris in the shadows.
    accentBright: "#ffdca0",
    dice: { body: "#1a120a" },
    copy: {
      kicker: "The boilers come to pressure",
      join: "A new hand signs the manifest",
      reconnect: "A hand returns to their station",
      depart: "A berth is struck from the manifest",
      gathering: "The gears are taking up their slack…",
      joinGathering: "Another berth is made ready…"
    }
  },
  pirate: {
    key: "pirate",
    // Sun-bleached gold on deep sea teal.
    accentBright: "#ffe8a8",
    dice: { body: "#0d1418" },
    copy: {
      kicker: "The anchor comes up",
      join: "A new hand climbs aboard",
      reconnect: "A hand hauled back over the rail",
      depart: "A name struck from the ship's articles",
      gathering: "The crew musters on deck…",
      joinGathering: "Another berth swings in the hold…"
    }
  },
  eastasian: {
    key: "eastasian",
    // Cinnabar and jade — lacquer, ink, and blossom.
    accentBright: "#ffab8f",
    dice: { body: "#120c0c" },
    copy: {
      kicker: "The scroll unrolls",
      join: "A new disciple bows in",
      reconnect: "A disciple returns to the courtyard",
      depart: "A disciple walks the road alone",
      gathering: "The courtyard fills in silence…",
      joinGathering: "Another cup is poured…"
    }
  },
  superhero: {
    key: "superhero",
    // Primary-color comic energy: heroic red-orange and sky blue.
    accentBright: "#ffb0a0",
    dice: { body: "#0a1020" },
    copy: {
      kicker: "The signal goes up",
      join: "A new cape answers the call",
      reconnect: "Comms back up — welcome back to the team",
      depart: "A hero goes off the grid",
      gathering: "The team is assembling…",
      joinGathering: "One more answers the call…"
    }
  },
  pulp: {
    key: "pulp",
    // Aged newsprint amber and jungle green — serial-adventure sepia.
    accentBright: "#ffd48f",
    dice: { body: "#161008" },
    copy: {
      kicker: "The expedition sets out",
      join: "Another adventurer signs on",
      reconnect: "An adventurer stumbles back into camp",
      depart: "An adventurer is lost to the jungle",
      gathering: "The expedition assembles at the airfield…",
      joinGathering: "One more seat on the plane…"
    }
  },
  cozy: {
    key: "cozy",
    // Hearth amber and soft sage — lamplight, wool, and rain on a window.
    accentBright: "#ffe0b8",
    dice: { body: "#1a1410" },
    copy: {
      kicker: "The kettle goes on",
      join: "Someone new pulls up a chair",
      reconnect: "A familiar face is back — kettle's still warm",
      depart: "Someone heads home for the night",
      gathering: "Chairs are being pulled around the table…",
      joinGathering: "Room for one more at the table…"
    }
  }
};

/** Every theme key, in declaration order — for dev galleries and pickers. */
export const THEME_KEYS = Object.keys(THEME_VISUALS) as ThemeKey[];

export function themeVisual(theme: ThemeKey | string | null | undefined): ThemeVisual {
  return THEME_VISUALS[(theme || "none") as ThemeKey] || THEME_VISUALS.none;
}

/** What each genre is called when its face lands. */
export const THEME_GENRES: Record<Exclude<ThemeKey, "none">, string> = {
  fantasy: "High fantasy",
  scifi: "Science fiction",
  horror: "Horror",
  noir: "Noir",
  modern: "Modern thriller",
  western: "Western",
  postapoc: "Post-apocalypse",
  cyberpunk: "Cyberpunk",
  spaceopera: "Space opera",
  gothic: "Gothic",
  urbanfantasy: "Urban fantasy",
  steampunk: "Steampunk",
  pirate: "High seas",
  eastasian: "Wuxia & legend",
  superhero: "Superhero",
  pulp: "Pulp adventure",
  cozy: "Cozy",
};
