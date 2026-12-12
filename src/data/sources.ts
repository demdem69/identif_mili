import type { VehicleSource } from '../types';

/**
 * Decks alimentés en direct par les catégories de l'English Wikipedia
 * (couverture mondiale). Aucune base de données locale.
 */
export const VEHICLE_SOURCES: VehicleSource[] = [
  { group: 'Terrestre', sub: 'Chars de combat', category: 'Category:Main battle tanks' },
  { group: 'Terrestre', sub: 'Chars moyens', category: 'Category:Medium tanks' },
  { group: 'Terrestre', sub: 'Chars légers', category: 'Category:Light tanks' },
  { group: 'Terrestre', sub: 'VCI', category: 'Category:Infantry fighting vehicles' },
  { group: 'Terrestre', sub: 'Transport de troupes blindé', category: 'Category:Armoured personnel carriers' },
  { group: 'Terrestre', sub: 'Blindés à roues', category: 'Category:Armoured cars' },
  { group: 'Terrestre', sub: 'Artillerie automotrice', category: 'Category:Self-propelled artillery' },
  { group: 'Terrestre', sub: 'Obusiers automoteurs', category: 'Category:Self-propelled howitzers' },
  { group: 'Terrestre', sub: 'Lance-roquettes', category: 'Category:Multiple rocket launchers' },
  { group: 'Terrestre', sub: 'Défense aérienne automotrice', category: 'Category:Self-propelled anti-aircraft guns' },
  { group: 'Terrestre', sub: 'Véhicules MRAP', category: 'Category:MRAP vehicles' },
  { group: 'Terrestre', sub: 'Véhicules de dépannage blindés', category: 'Category:Armoured recovery vehicles' },
  { group: 'Terrestre', sub: 'Véhicules amphibies blindés', category: 'Category:Amphibious armored fighting vehicles' },
  { group: 'Terrestre', sub: 'Véhicules du génie', category: 'Category:Military engineering vehicles' },
  { group: 'Terrestre', sub: 'Camions militaires', category: 'Category:Military trucks' },
  { group: 'Terrestre', sub: 'Blindés français', category: 'Category:Armoured fighting vehicles of France' },
  { group: 'Terrestre', sub: 'Véhicules militaires français', category: 'Category:Military vehicles of France' },
  { group: 'Aérien', sub: 'Aéronefs militaires français', category: 'Category:Military aircraft of France' },
  { group: 'Aérien', sub: 'Avions de chasse', category: 'Category:Fighter aircraft' },
  { group: 'Aérien', sub: 'Avions d’attaque', category: 'Category:Attack aircraft' },
  { group: 'Aérien', sub: 'Bombardiers', category: 'Category:Bombers' },
  { group: 'Aérien', sub: 'Transport militaire', category: 'Category:Military transport aircraft' },
  { group: 'Aérien', sub: 'Reconnaissance', category: 'Category:Reconnaissance aircraft' },
  { group: 'Aérien', sub: 'Ravitailleurs', category: 'Category:Tanker aircraft' },
  { group: 'Aérien', sub: 'Hélicoptères militaires', category: 'Category:Military helicopters' },
  { group: 'Aérien', sub: 'Drones', category: 'Category:Unmanned aerial vehicles' },
  // Conflit ukrainien : matériels des deux belligérants rencontrés sur le terrain
  { group: 'Ukraine', sub: 'Blindés ukrainiens', category: 'Category:Armoured fighting vehicles of Ukraine' },
  { group: 'Ukraine', sub: 'Blindés russes', category: 'Category:Armoured fighting vehicles of Russia' },
  { group: 'Ukraine', sub: 'Aéronefs ukrainiens', category: 'Category:Military aircraft of Ukraine' },
  { group: 'Ukraine', sub: 'Aéronefs russes', category: 'Category:Military aircraft of Russia' },
  { group: 'Ukraine', sub: 'Drones du conflit', category: 'Category:Unmanned aerial vehicles of Russia' },
];
