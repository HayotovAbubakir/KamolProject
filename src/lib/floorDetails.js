export const DEFAULT_ROOM_TYPES = [
  'bedrooms',
  'kidsBedroom',
  'kitchen',
  'livingRoom',
  'bathroom',
  'hall',
]

export function defaultFloorDetails({ bedrooms = 0, bathrooms = 0 } = {}) {
  return {
    rooms: {
      bedrooms: Number(bedrooms) || 0,
      kidsBedroom: 0,
      kitchen: 0,
      livingRoom: 0,
      bathroom: Number(bathrooms) || 0,
      hall: 0,
    },
    customRooms: [],
  }
}

export function resizeFloorDetails(value, floorCount, legacy = {}) {
  const count = Math.min(12, Math.max(1, Math.floor(Number(floorCount) || 1)))
  const floors = Array.isArray(value) ? value : []
  return Array.from({ length: count }, (_, index) => {
    const floor = floors[index]
    if (floor && typeof floor === 'object') {
      const sourceRooms = floor.rooms && typeof floor.rooms === 'object' ? floor.rooms : {}
      return {
        rooms: Object.fromEntries(
          DEFAULT_ROOM_TYPES.map((key) => [key, String(sourceRooms[key] ?? '0')]),
        ),
        customRooms: Array.isArray(floor.customRooms)
          ? floor.customRooms.map((room) => ({
              title: String(room?.title || ''),
              value: String(room?.value ?? '0'),
            }))
          : [],
      }
    }
    return defaultFloorDetails(index === 0 ? legacy : {})
  })
}
