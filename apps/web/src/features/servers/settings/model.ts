export type SettingValue = string | number | boolean
export type Settings = Record<string, SettingValue>
// what the fields hold: numbers stay as typed text until they are sent
export type Draft = Record<string, string | boolean>

export const CATEGORIES = [
  'general',
  'players',
  'loot',
  'robots',
  'machines',
  'time',
  'trade',
  'world',
  'other',
] as const

export type Category = (typeof CATEGORIES)[number]

export const FACT_KEYS = [
  'ServerVersion',
  'ServerWipeTime',
  'LastPlayedTime',
  'TotalEntityCount',
  'TotalObjectCount',
] as const

const exact = (...keys: string[]): RegExp => {
  return new RegExp(`^(${keys.join('|')})$`)
}

// first match wins, so the narrow rules sit above the prefixes they cut out of
const RULES: [Exclude<Category, 'other'>, RegExp][] = [
  [
    'general',
    exact(
      'WorldName',
      'Description',
      'MaxPlayers',
      'IsOnline',
      'IsWhitelisted',
      'FriendsOnly',
      'IsHardcore',
      'GameType',
      'SaveInterval',
      'HalloweenMode',
      'ServerGamePort',
      'ServerQueryPort'
    ),
  ],
  [
    'time',
    /^(DayDuration|NightDuration|NightTemperatureChangeLow|DayTemperatureChangeHigh)$/,
  ],
  [
    'trade',
    /^(ItemSellModifier|ItemBuyModifier|MinTraderDistance|TraderQuestTierModifier|NumberOfQuestsGeneratedPerDay|GenerateRandomQuests|MaximumOngoingQuests)$|^Quest|RandomQuestTime$|^RandomWorldEvent|^RandomRoadEvent/,
  ],
  [
    'loot',
    /^(ObjectRespawningEnabled|StructureVarientAffectsLootTier|LootstageIncrease|ItemDespawnTime|LootRefreshTime)$|ObjectDensity$|LootModifier$|GatherRate$|VehicleSpawnrate$|^Loot/,
  ],
  [
    'robots',
    /^(WorldRobot|Robot|Skuttler|Walker|Night)|^RefulingStationAffectWorldActivation$|^BiomeAffectsNightAttacks$/,
  ],
  ['machines', /^Machine|MachineProductionRate$/],
  [
    'players',
    /^(Player|Raiding|Disease)|Bleed|^(SkillPointsAtStart|CarryWeightModifier|TeamLimit|SicknessModifier|StartPositionRange|StartingItemTier|StartingMoney|StartingItems)$/,
  ],
  [
    'time',
    /^(Clear|Sparse|Cloudy|Overcast|LightRain|Storm|Stormy|Lightning|Fog|Foggyness|Solar)/,
  ],
  [
    'world',
    /^(LimitMapSize|MapSizeLimit|SpawnRegionSize|DynamicSpawnRegion|PVPZoneStartRadius|WorldSeed|StaticMap|WaterHeight|OverallTerrainHeight|WorldBiomeTemperature|WorldOvergrowth|EdgeThreshold|OrePercentage|StructureDensity|GeneralStructureSize|WorldRegrowth|Biome|Tundra|Cold|Temperate|Warm|Desert|Cliff|Flatness|Terrain|Grass|GroundLeaves|Forest|Debris|Tree|Rock|SmallRock|Bush|Vegitation|Flower|RailRoad|PowerLine|Highway|RuralRoad|Pathwa|City|Town|WindFields)|Distribution$|Structures$/,
  ],
]

export const categoryOf = (key: string): Category => {
  const rule = RULES.find(([, pattern]) => {
    return pattern.test(key)
  })
  return rule ? rule[0] : 'other'
}

// "PlayerXPCollected" -> "Player XP collected"
export const labelOf = (key: string): string => {
  const words = key
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .split(' ')
    .map((word, at) => {
      if (/^[A-Z]{2,}$/.test(word)) return word
      return at === 0 ? word : word.toLowerCase()
    })
  return words.join(' ')
}

const TICKS_AT_EPOCH = 621_355_968_000_000_000

// .NET ticks (100 ns since year 1) to epoch milliseconds
export const ticksToMs = (ticks: number): number => {
  return (ticks - TICKS_AT_EPOCH) / 10_000
}

// 0.4000000059604645 shows as 0.4, the typed value is what gets sent
export const display = (value: number): string => {
  return String(Number(value.toFixed(3)))
}

const sameNumber = (a: number, b: number): boolean => {
  return Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(a))
}

export const sameValue = (a: SettingValue, b: SettingValue): boolean => {
  if (typeof a === 'number' && typeof b === 'number') return sameNumber(a, b)
  return a === b
}

export const fieldValue = (value: SettingValue): string | boolean => {
  return typeof value === 'number' ? display(value) : value
}

// The keys whose field no longer shows what the server holds, with the value to send.
export const changedKeys = (original: Settings, draft: Draft): Settings => {
  const changed: Settings = {}
  for (const [key, typed] of Object.entries(draft)) {
    const was = original[key]
    if (was === undefined || typed === fieldValue(was)) continue
    if (typeof was === 'number') {
      const next = typeof typed === 'string' ? Number(typed) : Number.NaN
      if (typed === '' || !Number.isFinite(next)) continue
      changed[key] = next
    } else {
      changed[key] = typed
    }
  }
  return changed
}

export const matches = (key: string, query: string): boolean => {
  const needle = query.trim().toLowerCase()
  return (
    needle === '' ||
    key.toLowerCase().includes(needle.replaceAll(' ', '')) ||
    labelOf(key).toLowerCase().includes(needle)
  )
}
