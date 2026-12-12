export type Group = 'Terrestre' | 'Aérien' | 'Ukraine';

export interface Vehicle {
  id: string;
  name: string;
  category: Group;
  subCategory: string;
  country: string;
  description: string;
  thumbnail: string;
  /** Plusieurs images par véhicule (vignette article + images de l'article) */
  imageUrls: string[];
  commonsCategory?: string;
  pageUrl: string;
}

export interface VehicleSource {
  group: Group;
  sub: string;
  category: string;
}

export interface Deck {
  id: string;
  name: string;
  groupNames: string[];
  subKeys: string[];
  itemIds: string[];
  createdAt: string;
}

export interface VehicleStats {
  reviews: number;
  correct: number;
}

export type View = 'home' | 'explorer' | 'revision';
