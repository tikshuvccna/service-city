import type { IslandDef } from './types';
import { island1 } from './i01_port';

/** Island names for the map (all 11, even before their code exists). */
export const ISLAND_INFO: { n: number; name: string; topic: string; color: string; theme: string }[] = [
  { n: 1, name: 'נמל הרציפים', topic: 'פורטים', color: '#4c9be8', theme: 'st_ship' },
  { n: 2, name: 'גשר לחיצת היד', topic: 'TCP: לחיצת יד משולשת', color: '#ff8a7a', theme: 'st_pad' },
  { n: 3, name: 'מסילת המקטעים', topic: 'מקטעים ואישורים', color: '#ffc94a', theme: 'st_table' },
  { n: 4, name: 'אצטדיון השידור החי', topic: 'UDP ושידור חי', color: '#b9a6ff', theme: 'st_stage' },
  { n: 5, name: 'הספרייה התלויה', topic: 'DNS', color: '#9b7cf0', theme: 'st_tower' },
  { n: 6, name: 'שדרת הדפים', topic: 'HTTP ו-HTTPS', color: '#16b3a3', theme: 'st_lock' },
  { n: 7, name: 'מגדל ההובלה', topic: 'FTP', color: '#e0a321', theme: 'st_elevator' },
  { n: 8, name: 'מרכז הדואר המרחף', topic: 'דואר: SMTP, POP3, IMAP', color: '#ff8a5b', theme: 'st_mailbox' },
  { n: 9, name: 'תחנת הרכבל', topic: 'DHCP', color: '#4cc3b5', theme: 'st_cablecar' },
  { n: 10, name: 'מגדל הבקרה', topic: 'הגדרת DHCP בנתב', color: '#6c8cff', theme: 'st_machine' },
  { n: 11, name: 'המרכזייה', topic: 'הכול יחד', color: '#ff6b9a', theme: 'st_board' },
];

export const ISLANDS: Record<number, IslandDef> = { 1: island1 };
export function registerIsland(d: IslandDef) { ISLANDS[d.n] = d; }
