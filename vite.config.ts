import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const TRACKER_FILE_PATH = fileURLToPath(
  new URL('./database/realtime_login_tracker.json', import.meta.url)
);

interface TrackerLogEntry {
  id: string;
  timestampUtc: string;
  timestampIst: string;
  eventType: string;
  sessionStatus: string;
  operatorName: string;
  employeeId: string;
  email: string | null;
  passwordMasked: string;
  authProvider: string;
  role: string;
  shift: string;
}

function formatIstFromIso(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return `${dt.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    dateStyle: 'medium',
    timeStyle: 'medium',
    hour12: false,
  })} IST`;
}

function toStarMask(raw: unknown): string {
  return String(raw ?? '******** · verified').replace(/•/g, '*');
}

function normalizeTrackerEntry(raw: Record<string, unknown>): TrackerLogEntry {
  const createdAt = String(raw.created_at ?? raw.timestampUtc ?? new Date().toISOString());
  return {
    id: String(raw.id ?? `evt-${Date.now()}`),
    timestampUtc: createdAt,
    timestampIst: formatIstFromIso(createdAt),
    eventType: String(raw.event_type ?? raw.eventType ?? 'SIGN_IN'),
    sessionStatus: String(raw.session_status ?? raw.sessionStatus ?? 'ACTIVE'),
    operatorName: String(raw.operator_name ?? raw.operatorName ?? 'Operator'),
    employeeId: String(raw.employee_id ?? raw.employeeId ?? 'UNKNOWN'),
    email: raw.email ? String(raw.email) : null,
    passwordMasked: toStarMask(raw.credential_mask ?? raw.passwordMasked),
    authProvider: String(raw.auth_provider ?? raw.authProvider ?? 'EMPLOYEE_ID_SHIFT_SIGNIN'),
    role: String(raw.role ?? 'Operator'),
    shift: String(raw.shift ?? 'Shift B (14:00–22:00)'),
  };
}

function readExistingTrackerEntries(): TrackerLogEntry[] {
  try {
    if (!fs.existsSync(TRACKER_FILE_PATH)) return [];
    const parsed = JSON.parse(fs.readFileSync(TRACKER_FILE_PATH, 'utf8')) as {
      records?: TrackerLogEntry[];
    };
    return Array.isArray(parsed.records) ? parsed.records : [];
  } catch {
    return [];
  }
}

function writeTrackerEntries(records: TrackerLogEntry[]): void {
  const payload = {
    description:
      'Real-time ONGC Sign-Up, Sign-In, and Sign-Out tracking log (synced automatically from /login and Supabase login_history)',
    lastSyncedAt: new Date().toISOString(),
    totalRecords: records.length,
    records,
  };
  fs.writeFileSync(TRACKER_FILE_PATH, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
}

function ongcLoginTrackerSyncPlugin(): Plugin {
  return {
    name: 'ongc-login-tracker-sync',
    configureServer(server) {
      server.middlewares.use('/__ongc/login-tracker', (req, res) => {
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.end('Method Not Allowed');
          return;
        }

        let rawBody = '';
        let aborted = false;
        req.on('data', (chunk: Buffer) => {
          rawBody += chunk.toString('utf8');
          if (rawBody.length > 131072) {
            aborted = true;
            res.statusCode = 413;
            res.end('Payload Too Large');
            req.destroy();
          }
        });

        req.on('end', () => {
          if (aborted) return;
          try {
            const parsed = JSON.parse(rawBody || '{}') as {
              records?: Record<string, unknown>[];
              replaceAll?: boolean;
            };
            const incoming = (parsed.records ?? []).map(normalizeTrackerEntry);
            const merged = new Map<string, TrackerLogEntry>();
            for (const item of incoming) merged.set(item.id, item);
            if (!parsed.replaceAll) {
              for (const existing of readExistingTrackerEntries()) {
                if (!merged.has(existing.id)) merged.set(existing.id, existing);
              }
            }
            const sorted = Array.from(merged.values())
              .sort((a, b) => new Date(b.timestampUtc).getTime() - new Date(a.timestampUtc).getTime())
              .slice(0, 250);
            writeTrackerEntries(sorted);
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ ok: true, totalRecords: sorted.length }));
          } catch {
            res.statusCode = 400;
            res.end(JSON.stringify({ ok: false }));
          }
        });
      });
    },
  };
}

export default defineConfig({
  root: fileURLToPath(new URL('./frontend', import.meta.url)),
  envDir: fileURLToPath(new URL('.', import.meta.url)),
  publicDir: fileURLToPath(new URL('./frontend/public', import.meta.url)),
  plugins: [react(), tailwindcss(), ongcLoginTrackerSyncPlugin()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./frontend/src', import.meta.url)),
      '@core': fileURLToPath(new URL('./core', import.meta.url)),
      '@db': fileURLToPath(new URL('./database', import.meta.url)),
    },
  },
  server: {
    watch: {
      ignored: ['**/database/realtime_login_tracker.json'],
    },
    fs: {
      allow: [fileURLToPath(new URL('.', import.meta.url))],
    },
  },
  build: {
    outDir: fileURLToPath(new URL('./dist', import.meta.url)),
    emptyOutDir: true,
  },
});
