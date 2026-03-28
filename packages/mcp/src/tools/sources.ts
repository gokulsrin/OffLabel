import { z } from 'zod';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { Database } from '@offlabel/core';
import { insertSource, findSources, findStaleSources, updateSource, getProfile, upsertProfile } from '@offlabel/core';
import type { UpsertProfile } from '@offlabel/core';
import { textResult, errorResult } from '../helpers/response.js';

function resolveGuidesDir(): string {
  if (process.env.OFFLABEL_GUIDES_PATH) {
    return process.env.OFFLABEL_GUIDES_PATH;
  }
  const thisDir = dirname(fileURLToPath(import.meta.url));
  return join(thisDir, '..', '..', '..', '..', 'docs', 'portal-guides');
}

export function registerSourcesTools(server: McpServer, db: Database): void {
  server.registerTool('sources_list', {
    description:
      'List all registered data sources with their sync status, type, and last synced time. Shows where the user has health data.',
    inputSchema: z.object({}),
  }, async () => {
    try {
      const sources = findSources(db);
      return textResult(sources);
    } catch (e) {
      return errorResult((e as Error).message);
    }
  });

  server.registerTool('sources_add', {
    description:
      'Register a new data source (portal, API, device, file, or iOS companion). This tracks where the user has health data.',
    inputSchema: z.object({
      name: z.string().describe('Source name (e.g., "Stanford MyChart", "Oura Ring")'),
      type: z.enum(['portal', 'api', 'device', 'file', 'ios-companion']).describe('Kind of source'),
      url: z.string().optional().describe('Login URL for portals'),
      portal_type: z.string().optional().describe('Known portal template (mychart, quest, labcorp)'),
      data_types: z.string().optional().describe('What data is available (labs, meds, vitals, etc.)'),
      auth_method: z.string().optional().describe('browser-login, oauth, api-key, manual-export'),
      notes: z.string().optional().describe('User context about this source'),
      config: z.record(z.unknown()).optional().describe('Source-specific configuration'),
    }),
  }, async (input) => {
    try {
      const source = insertSource(db, input as Parameters<typeof insertSource>[1]);
      return textResult(source);
    } catch (e) {
      return errorResult((e as Error).message);
    }
  });

  server.registerTool('sources_guide', {
    description:
      'Get the navigation/extraction guide for a known health portal. Contains login URL, step-by-step navigation hints, gotchas, and data mapping tips.',
    inputSchema: z.object({
      portal_type: z.string().describe('Portal type (e.g., mychart, quest, labcorp)'),
    }),
  }, async ({ portal_type }) => {
    try {
      const guidesDir = resolveGuidesDir();
      const filePath = join(guidesDir, `${portal_type}.md`);
      try {
        const content = readFileSync(filePath, 'utf-8');
        return textResult(content);
      } catch {
        let available: string[] = [];
        try {
          available = readdirSync(guidesDir)
            .filter((f) => f.endsWith('.md'))
            .map((f) => f.replace('.md', ''));
        } catch {
          // guides dir doesn't exist yet
        }
        const msg = available.length > 0
          ? `No guide found for "${portal_type}". Available guides: ${available.join(', ')}`
          : `No guide found for "${portal_type}". No portal guides exist yet. Create guides in docs/portal-guides/.`;
        return errorResult(msg);
      }
    } catch (e) {
      return errorResult((e as Error).message);
    }
  });

  server.registerTool('sources_update_sync', {
    description:
      'Update the sync status of a data source after extraction. Sets last_synced to now.',
    inputSchema: z.object({
      source_id: z.string().describe('Source UUID'),
      status: z.enum(['never', 'synced', 'stale', 'error']).describe('New sync status'),
      record_count: z.number().int().optional().describe('Number of records imported'),
    }),
  }, async ({ source_id, status, record_count }) => {
    try {
      const partial: Record<string, unknown> = {
        sync_status: status,
        last_synced: new Date().toISOString(),
      };
      if (record_count !== undefined) partial.record_count = record_count;
      const updated = updateSource(db, source_id, partial);
      return textResult(updated);
    } catch (e) {
      return errorResult((e as Error).message);
    }
  });

  server.registerTool('sources_stale', {
    description:
      "List data sources that are overdue for sync (sync_status = 'stale'). Use this to prioritize which sources to refresh.",
    inputSchema: z.object({}),
  }, async () => {
    try {
      const stale = findStaleSources(db);
      return textResult(stale);
    } catch (e) {
      return errorResult((e as Error).message);
    }
  });

  server.registerTool('profile_get', {
    description:
      'Get the user profile (demographics: DOB, sex, height, blood type, ethnicity). Returns null if no profile has been set. Use this to contextualize health data interpretation (e.g., age-adjusted reference ranges).',
    inputSchema: z.object({}),
  }, async () => {
    try {
      const profile = getProfile(db);
      if (!profile) {
        return textResult({ message: 'No profile set. Use profile_update to set user demographics.' });
      }
      return textResult(profile);
    } catch (e) {
      return errorResult((e as Error).message);
    }
  });

  server.registerTool('profile_update', {
    description:
      'Set or update user demographics. Only provided fields are changed — omitted fields are preserved. This is a singleton (one profile per database).',
    inputSchema: z.object({
      date_of_birth: z.string().optional().describe('Date of birth (ISO 8601, e.g., 1990-05-15)'),
      sex: z.enum(['male', 'female', 'other']).optional().describe('Biological sex'),
      height_cm: z.number().optional().describe('Height in centimeters'),
      blood_type: z.string().optional().describe('Blood type (e.g., O+, A-, AB+)'),
      ethnicity: z.string().optional().describe('Ethnicity'),
      data: z.record(z.unknown()).optional().describe('Additional profile data (occupation, emergency contact, etc.)'),
    }),
  }, async (input) => {
    try {
      const current = getProfile(db);
      const merged: UpsertProfile = {
        date_of_birth: input.date_of_birth ?? current?.date_of_birth ?? null,
        sex: input.sex ?? current?.sex ?? null,
        height_cm: input.height_cm ?? current?.height_cm ?? null,
        blood_type: input.blood_type ?? current?.blood_type ?? null,
        ethnicity: input.ethnicity ?? current?.ethnicity ?? null,
        data: input.data ?? current?.data ?? null,
      };
      const profile = upsertProfile(db, merged);
      return textResult(profile);
    } catch (e) {
      return errorResult((e as Error).message);
    }
  });
}
