type Astronomy = Pick<typeof import("astronomy-engine"),
  "Body" | "Ecliptic" | "GeoVector" | "Illumination" | "MoonPhase" | "SiderealTime" | "MakeTime" | "e_tilt" |
  "HelioVector" | "CorrectLightTravel" | "Vector">;

export function createEngine(): Astronomy & {
  /** The IANA zone at a pair of coordinates (tz-lookup). */
  zoneAt(latitude: number, longitude: number): string;
};
