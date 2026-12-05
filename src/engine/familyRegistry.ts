import type { FamilyPluginDescriptor } from '../shared/types';

export const FAMILY_REGISTRY: FamilyPluginDescriptor[] = [
  {
    id: 'solar_farm',
    name: 'Solar Farm Inspection',
    description:
      'Utility-scale multi-section photovoltaic farm grids with service corridors, irradiance variation, cloud shadows, and physical occlusions.',
    implemented: true,
    statusLabel: 'Active Generator',
    supportedDefects: ['dust', 'cracked', 'broken', 'discoloration'],
    supportedCategories: 6,
  },
  {
    id: 'pv_array',
    name: 'Photovoltaic Panel Arrays',
    description:
      'Commercial rooftop & compact PV string arrays with tight inter-panel spacing, conduit runs, and thermal/structural defects.',
    implemented: true,
    statusLabel: 'Active Generator',
    supportedDefects: ['dust', 'cracked', 'broken', 'discoloration'],
    supportedCategories: 6,
  },
  {
    id: 'solar_section',
    name: 'Solar Installation Sections',
    description:
      'High-detail close-up array sections emphasizing individual silicon cell grids, busbar traces, micro-fractures, and delamination.',
    implemented: true,
    statusLabel: 'Active Generator',
    supportedDefects: ['dust', 'cracked', 'broken', 'discoloration'],
    supportedCategories: 6,
  },
  {
    id: 'agricultural_fields',
    name: 'Agricultural Fields',
    description:
      'Planned domain plugin for crop row counting, irrigation stress localization, and canopy occlusion analysis.',
    implemented: false,
    statusLabel: 'Planned Extension',
    supportedDefects: ['blight', 'water_stress', 'weed_patch'],
    supportedCategories: 0,
  },
  {
    id: 'road_infrastructure',
    name: 'Road Infrastructure',
    description:
      'Planned domain plugin for pavement crack quantification, lane marking wear, and pothole localization.',
    implemented: false,
    statusLabel: 'Planned Extension',
    supportedDefects: ['alligator_crack', 'pothole', 'faded_marking'],
    supportedCategories: 0,
  },
  {
    id: 'industrial_manufacturing',
    name: 'Industrial Manufacturing',
    description:
      'Planned domain plugin for PCB solder inspection, surface scratch localization, and assembly verification.',
    implemented: false,
    statusLabel: 'Planned Extension',
    supportedDefects: ['missing_component', 'surface_scratch', 'misalignment'],
    supportedCategories: 0,
  },
  {
    id: 'buildings',
    name: 'Building Facades & Roofs',
    description:
      'Planned domain plugin for structural facade spalling, window damage counting, and thermal leakage.',
    implemented: false,
    statusLabel: 'Planned Extension',
    supportedDefects: ['spalling', 'broken_glazing', 'moisture_stain'],
    supportedCategories: 0,
  },
  {
    id: 'traffic_scenes',
    name: 'Traffic & Mobility Scenes',
    description:
      'Planned domain plugin for multi-lane vehicle counting, occlusion reasoning, and signage visibility.',
    implemented: false,
    statusLabel: 'Planned Extension',
    supportedDefects: ['occluded_sign', 'lane_obstruction'],
    supportedCategories: 0,
  },
];
