import type { APIRoute } from 'astro';
import { loadGarden } from '../lib/load-garden';
export const GET: APIRoute = async () =>
  Response.json(await loadGarden(true), { headers: { 'Access-Control-Allow-Origin': '*' } });
