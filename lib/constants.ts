export const BUCKETS = [
  { id: 'HERO', label: 'Hero / Most Complex', description: 'High-end CG creatures, heavy simulations, massive environments', color: '#ef4444' },
  { id: 'COMPLEX', label: 'Complex', description: '3D set extensions, digital doubles, medium-density FX', color: '#f97316' },
  { id: 'MEDIUM', label: 'Medium', description: 'Green screen comps, simple 3D props, sky replacements', color: '#eab308' },
  { id: 'MEDIUM_LOW', label: 'Medium-Low / Low', description: '2D cleanup, wire removal, simple monitors', color: '#22c55e' },
  { id: 'COMP_ONLY', label: 'Comp Only', description: 'Basic plate integration and color work', color: '#3b82f6' },
] as const

export type BucketId = 'HERO' | 'COMPLEX' | 'MEDIUM' | 'MEDIUM_LOW' | 'COMP_ONLY'

// Default unit costs per bucket per region (cost per shot in GBP)
export const DEFAULT_COST_PROFILES: Record<string, Record<BucketId, number>> = {
  london: {
    HERO: 85000,
    COMPLEX: 45000,
    MEDIUM: 22000,
    MEDIUM_LOW: 8000,
    COMP_ONLY: 3500,
  },
  india: {
    HERO: 35000,
    COMPLEX: 18000,
    MEDIUM: 9000,
    MEDIUM_LOW: 3500,
    COMP_ONLY: 1500,
  },
  eastern_europe: {
    HERO: 55000,
    COMPLEX: 28000,
    MEDIUM: 14000,
    MEDIUM_LOW: 5500,
    COMP_ONLY: 2200,
  },
}

export const REGIONS = [
  { id: 'london', label: 'London / North America' },
  { id: 'india', label: 'India / Southeast Asia' },
  { id: 'eastern_europe', label: 'Eastern Europe' },
]

export const SHOW_TYPES = ['Film', 'Series', 'Mini-Series', 'Documentary', 'Commercial']

export const ADDITIONAL_SPEND_DEFAULTS = [
  { label: 'Computer Purchases', amount: 9000 },
  { label: 'Equipment Purchases', amount: 25000 },
  { label: 'Cyber Scanning', amount: 50000 },
  { label: 'Lidar', amount: 50000 },
  { label: 'Plate Photography', amount: 25000 },
  { label: 'Cell Phones', amount: 1530 },
  { label: 'Office Supplies', amount: 2000 },
  { label: 'Craft Services', amount: 2000 },
  { label: 'Expendables', amount: 2500 },
  { label: 'Box Rentals', amount: 3000 },
]

export const ASSET_TYPES = [
  { id: 'CG_CHARACTER', label: 'CG Character' },
  { id: 'CG_VEHICLE', label: 'CG Vehicle' },
  { id: 'CG_PROP', label: 'CG Prop' },
  { id: 'CG_ENVIRONMENT', label: 'CG Environment' },
  { id: 'DIGITAL_DOUBLE', label: 'Digital Double' },
  { id: 'MATTE_PAINTING', label: 'Matte Painting' },
  { id: 'CREATURE', label: 'Creature' },
  { id: 'FX', label: 'FX / Simulation' },
  { id: 'OTHER', label: 'Other' },
]

export const TSHIRT_SIZES = {
  small: {
    label: 'Small',
    description: 'Under 200 shots, single supervisor',
    weeks: { prep: 4, shoot: 6, post: 16 },
    crew: [
      { role: 'VFX Supervisor', ratePerWeek: 5500, phase: 'all' },
      { role: 'VFX Producer', ratePerWeek: 3500, phase: 'all' },
      { role: 'VFX Coordinator', ratePerWeek: 1500, phase: 'all' },
    ],
  },
  medium: {
    label: 'Medium',
    description: '200–600 shots, small core team',
    weeks: { prep: 6, shoot: 10, post: 24 },
    crew: [
      { role: 'VFX Supervisor', ratePerWeek: 5500, phase: 'all' },
      { role: 'VFX Producer', ratePerWeek: 3500, phase: 'all' },
      { role: 'VFX Coordinator', ratePerWeek: 1500, phase: 'all' },
      { role: 'VFX Coordinator', ratePerWeek: 1500, phase: 'post' },
      { role: 'Data Wrangler', ratePerWeek: 1800, phase: 'shoot' },
    ],
  },
  large: {
    label: 'Large',
    description: '600–1200 shots, full production team',
    weeks: { prep: 10, shoot: 14, post: 32 },
    crew: [
      { role: 'VFX Supervisor (On-Set)', ratePerWeek: 6500, phase: 'all' },
      { role: 'VFX Supervisor (Post)', ratePerWeek: 5500, phase: 'post' },
      { role: 'VFX Producer', ratePerWeek: 3500, phase: 'all' },
      { role: 'VFX Associate Producer', ratePerWeek: 2500, phase: 'post' },
      { role: 'VFX Coordinator', ratePerWeek: 1500, phase: 'all' },
      { role: 'VFX Coordinator', ratePerWeek: 1500, phase: 'all' },
      { role: 'Data Wrangler', ratePerWeek: 1800, phase: 'shoot' },
      { role: 'Production Assistant', ratePerWeek: 900, phase: 'post' },
    ],
  },
  tentpole: {
    label: 'Tentpole',
    description: '1200+ shots, studio-scale production',
    weeks: { prep: 14, shoot: 18, post: 48 },
    crew: [
      { role: 'VFX Executive Producer', ratePerWeek: 8000, phase: 'all' },
      { role: 'VFX Supervisor (On-Set)', ratePerWeek: 7000, phase: 'all' },
      { role: 'VFX Supervisor (Post)', ratePerWeek: 6000, phase: 'post' },
      { role: 'VFX Supervisor (Post)', ratePerWeek: 6000, phase: 'post' },
      { role: 'VFX Producer', ratePerWeek: 4000, phase: 'all' },
      { role: 'VFX Producer', ratePerWeek: 4000, phase: 'post' },
      { role: 'VFX Associate Producer', ratePerWeek: 2800, phase: 'all' },
      { role: 'VFX Coordinator', ratePerWeek: 1600, phase: 'all' },
      { role: 'VFX Coordinator', ratePerWeek: 1600, phase: 'all' },
      { role: 'VFX Coordinator', ratePerWeek: 1600, phase: 'post' },
      { role: 'Data Wrangler', ratePerWeek: 1800, phase: 'shoot' },
      { role: 'Data Wrangler', ratePerWeek: 1800, phase: 'shoot' },
      { role: 'Production Assistant', ratePerWeek: 900, phase: 'all' },
    ],
  },
}

export const PHASE_LABELS: Record<string, string> = {
  prep: 'Prep',
  shoot: 'Shoot',
  post: 'Post',
  all: 'Full Show',
}
