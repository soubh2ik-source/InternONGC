import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  CheckCircle2,
  Eye,
  EyeOff,
  History,
  KeyRound,
  LogIn,
  LogOut,
  ShieldCheck,
  User,
  UserPlus,
} from 'lucide-react';
import { OngcLogo, WaveContours } from '@/components/brand/OngcBrandMark.tsx';
import { HeroKineticText } from '@/components/effects/HeroKineticText.tsx';
import FoldSend from '@/components/effects/FoldSend.tsx';
import { emitAuthMorphToast } from '@/components/effects/AuthMorphToast.tsx';
import { ChangePasswordOtpDialog } from '@/components/auth/ChangePasswordOtpDialog.tsx';
import {
  LiquidGlassErrorPopup,
  type LiquidGlassPasswordError,
} from '@/components/effects/LiquidGlassErrorPopup.tsx';
import { preloadHeroImages } from '@/components/effects/HeroWaterSurface.tsx';
import { RevealBlock } from '@/components/effects/ScrollChoreography.tsx';
import { FooterBar, TopNavBar } from '@/components/layout/AppShell.tsx';
import { useTelemetry } from '@/context/TelemetryContext.tsx';
import {
  fetchUserPresentRoster,
  isSupabaseConfigured,
  lookupOperatorByEmployeeIdDb,
  removeOperatorPhotoDb,
  requestAssetAccessDb,
  subscribeToUserPresent,
  uploadOperatorPhotoDb,
  validateOperatorIdentityUniqueness,
  type UserPresentRecord,
} from '@db/supabaseDatabase.ts';
import type { ShiftName, UserRole } from '@core/types/monitoring.ts';

type PortalView = 'WELCOME' | 'SIGN_IN' | 'SIGN_UP' | 'VERIFIED';

const ROLES: UserRole[] = ['Operator', 'Production Engineer', 'Plant Manager', 'Admin'];
const SHIFTS: ShiftName[] = [
  'Shift A (06:00–14:00)',
  'Shift B (14:00–22:00)',
  'Shift C (22:00–06:00)',
];

const PROFILE_STORE_KEY = 'ongc-operator-profiles:v2';
const LEGACY_PHOTO_KEY_PREFIX = 'ongc-operator-photo:';

interface StoredOperatorProfile {
  employeeId: string;
  email?: string;
  name: string;
  role: UserRole;
  shift: ShiftName;
  assetScope: string;
  photoUrl: string | null;
  credHash?: string;
  updatedAt: string;
}

interface PresetProfile {
  role: UserRole;
  employeeId: string;
  name: string;
  email: string;
  shift?: ShiftName;
  assetScope?: string;
}

const PRESET_PROFILES: PresetProfile[] = [
  {
    role: 'Operator',
    employeeId: 'ONGC-208114',
    name: 'R. Verma',
    email: 'r.verma@ongc.co.in',
  },
  {
    role: 'Production Engineer',
    employeeId: 'ONGC-104892',
    name: 'S. Dutta',
    email: 's.dutta@ongc.co.in',
  },
  {
    role: 'Admin',
    employeeId: 'ONGC-900012',
    name: 'S. Nair',
    email: 's.nair@ongc.co.in',
  },
];

async function hashOperatorSecret(rawPassword: string): Promise<string> {
  const clean = rawPassword;
  try {
    if (typeof crypto !== 'undefined' && crypto.subtle && typeof TextEncoder !== 'undefined') {
      const bytes = new TextEncoder().encode(`ongc-auth-profile:${clean}`);
      const digest = await crypto.subtle.digest('SHA-256', bytes);
      return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    }
  } catch {
    // Fallback below if Web Crypto is unavailable
  }
  let acc = 2166136261;
  for (let i = 0; i < clean.length; i++) {
    acc ^= clean.charCodeAt(i);
    acc = Math.imul(acc, 16777619);
  }
  return `fnv-${(acc >>> 0).toString(16)}`;
}

function readProfileMap(): Record<string, StoredOperatorProfile> {
  try {
    localStorage.removeItem(`${LEGACY_PHOTO_KEY_PREFIX}latest`);
    const raw = localStorage.getItem(PROFILE_STORE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, StoredOperatorProfile>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function findStoredProfileById(employeeId: string): StoredOperatorProfile | null {
  const cleanId = employeeId.trim().toUpperCase();
  if (!cleanId) return null;
  const map = readProfileMap();
  return map[`id:${cleanId}`] ?? null;
}

function findStoredProfileByEmail(email?: string): StoredOperatorProfile | null {
  const cleanEmail = (email ?? '').trim().toLowerCase();
  if (!cleanEmail) return null;
  const map = readProfileMap();
  return map[`email:${cleanEmail}`] ?? null;
}

function mergeMatchedProfiles(
  byId: StoredOperatorProfile | null,
  byEmail: StoredOperatorProfile | null
): StoredOperatorProfile | null {
  if (byId && byEmail) {
    if (byId.employeeId !== byEmail.employeeId) return null;
    return {
      ...byId,
      ...byEmail,
      email: byEmail.email ?? byId.email,
      name: byEmail.name || byId.name,
      photoUrl: byEmail.photoUrl ?? byId.photoUrl ?? null,
      credHash: byEmail.credHash ?? byId.credHash,
    };
  }
  return byEmail ?? byId;
}

function findStoredProfile(employeeId: string, email?: string): StoredOperatorProfile | null {
  const byId = findStoredProfileById(employeeId);
  const byEmail = findStoredProfileByEmail(email);
  return mergeMatchedProfiles(byId, byEmail) ?? byEmail ?? byId;
}

function saveStoredProfile(profile: StoredOperatorProfile): void {
  try {
    const map = readProfileMap();
    const cleanId = profile.employeeId.trim().toUpperCase();
    const cleanEmail = (profile.email ?? '').trim().toLowerCase();
    const cleanRecord: StoredOperatorProfile = {
      ...profile,
      employeeId: cleanId,
      email: cleanEmail || undefined,
    };
    if (cleanId) map[`id:${cleanId}`] = cleanRecord;
    if (cleanEmail) map[`email:${cleanEmail}`] = cleanRecord;
    localStorage.setItem(PROFILE_STORE_KEY, JSON.stringify(map));
    window.dispatchEvent(new Event('ongc-operator-profile-updated'));
  } catch {
    // Ignore storage quota exceptions silently without disrupting auth
  }
}

function clearStoredProfilePhoto(employeeId: string, email?: string): void {
  try {
    const map = readProfileMap();
    const cleanId = employeeId.trim().toUpperCase();
    const cleanEmail = (email ?? '').trim().toLowerCase();
    if (cleanId && map[`id:${cleanId}`]) {
      map[`id:${cleanId}`] = { ...map[`id:${cleanId}`], photoUrl: null, updatedAt: new Date().toISOString() };
    }
    if (cleanEmail && map[`email:${cleanEmail}`]) {
      map[`email:${cleanEmail}`] = { ...map[`email:${cleanEmail}`], photoUrl: null, updatedAt: new Date().toISOString() };
    }
    localStorage.setItem(PROFILE_STORE_KEY, JSON.stringify(map));
    window.dispatchEvent(new Event('ongc-operator-profile-updated'));
  } catch {
    // Ignore storage errors cleanly
  }
}

function removeStoredProfile(employeeId: string, email?: string): void {
  try {
    const map = readProfileMap();
    const cleanId = employeeId.trim().toUpperCase();
    const cleanEmail = (email ?? '').trim().toLowerCase();
    let changed = false;
    if (cleanId && map[`id:${cleanId}`]) {
      const linkedEmail = (map[`id:${cleanId}`].email ?? '').trim().toLowerCase();
      delete map[`id:${cleanId}`];
      changed = true;
      if (linkedEmail && map[`email:${linkedEmail}`]) {
        delete map[`email:${linkedEmail}`];
      }
    }
    if (cleanEmail && map[`email:${cleanEmail}`]) {
      const linkedId = (map[`email:${cleanEmail}`].employeeId ?? '').trim().toUpperCase();
      delete map[`email:${cleanEmail}`];
      changed = true;
      if (linkedId && map[`id:${linkedId}`]) {
        delete map[`id:${linkedId}`];
      }
    }
    if (changed) {
      localStorage.setItem(PROFILE_STORE_KEY, JSON.stringify(map));
      window.dispatchEvent(new Event('ongc-operator-profile-updated'));
    }
  } catch {
    // Ignore storage errors cleanly
  }
}

function syncLocalProfilesWithRoster(records: UserPresentRecord[]): boolean {
  try {
    const map = readProfileMap();
    const byId = new Map<string, UserPresentRecord>();
    for (const r of records) {
      const id = (r.employee_id ?? '').trim().toUpperCase();
      if (id) byId.set(id, r);
    }

    let changed = false;

    // 1. Collect existing cached photoUrl/credHash per employeeId before pruning/re-keying
    const preserved = new Map<string, StoredOperatorProfile>();
    for (const [key, entry] of Object.entries(map)) {
      const entryId = (entry?.employeeId ?? '').trim().toUpperCase();
      if (!entryId || !byId.has(entryId)) {
        delete map[key];
        changed = true;
        continue;
      }
      const prev = preserved.get(entryId);
      if (!prev) {
        preserved.set(entryId, entry);
      } else {
        preserved.set(entryId, {
          ...prev,
          ...entry,
          photoUrl: entry.photoUrl || prev.photoUrl || null,
          credHash: entry.credHash ?? prev.credHash,
        });
      }
    }

    // 2. Sync edited fields (name, email, role, shift, assetScope, photo_url) from Supabase while keeping credHash
    for (const [id, remote] of byId.entries()) {
      const local = preserved.get(id);
      const hasPhotoColumn = 'photo_url' in remote;
      const remotePhotoUrl = hasPhotoColumn
        ? ((remote.photo_url ?? '').trim() || null)
        : undefined;

      if (!local) {
        if (remotePhotoUrl) {
          const nextName = (remote.full_name ?? '').trim() || 'Operator';
          const nextEmail = (remote.email ?? '').trim().toLowerCase() || undefined;
          const seeded: StoredOperatorProfile = {
            employeeId: id,
            email: nextEmail,
            name: nextName,
            role: remote.role,
            shift: remote.shift,
            assetScope: (remote.asset_scope ?? '').trim() || 'Mumbai Offshore & Mehsana',
            photoUrl: remotePhotoUrl,
            updatedAt: remote.photo_updated_at || remote.updated_at || new Date().toISOString(),
          };
          map[`id:${id}`] = seeded;
          if (nextEmail) map[`email:${nextEmail}`] = seeded;
          changed = true;
        }
        continue;
      }

      const nextName = (remote.full_name ?? '').trim() || local.name;
      const nextEmail = (remote.email ?? '').trim().toLowerCase() || undefined;
      const nextRole = remote.role ?? local.role;
      const nextShift = remote.shift ?? local.shift;
      const nextScope = (remote.asset_scope ?? '').trim() || local.assetScope;
      const oldEmail = (local.email ?? '').trim().toLowerCase() || undefined;
      const nextPhotoUrl = hasPhotoColumn
        ? (remotePhotoUrl
            ? remotePhotoUrl
            : local.photoUrl?.startsWith('http')
              ? null
              : (local.photoUrl ?? null))
        : (local.photoUrl ?? null);

      const fieldsChanged =
        local.name !== nextName ||
        oldEmail !== nextEmail ||
        local.role !== nextRole ||
        local.shift !== nextShift ||
        local.assetScope !== nextScope ||
        (local.photoUrl ?? null) !== nextPhotoUrl;

      const updated: StoredOperatorProfile = {
        ...local,
        employeeId: id,
        email: nextEmail,
        name: nextName,
        role: nextRole,
        shift: nextShift,
        assetScope: nextScope,
        photoUrl: nextPhotoUrl,
        updatedAt: fieldsChanged ? remote.updated_at || new Date().toISOString() : local.updatedAt,
      };

      if (fieldsChanged) {
        changed = true;
        if (oldEmail && oldEmail !== nextEmail && map[`email:${oldEmail}`]) {
          delete map[`email:${oldEmail}`];
        }
        map[`id:${id}`] = updated;
        if (nextEmail) {
          map[`email:${nextEmail}`] = updated;
        }
      } else if (nextEmail && !map[`email:${nextEmail}`]) {
        map[`email:${nextEmail}`] = updated;
        changed = true;
      }
    }

    if (changed) {
      localStorage.setItem(PROFILE_STORE_KEY, JSON.stringify(map));
      window.dispatchEvent(new Event('ongc-operator-profile-updated'));
    }
    return changed;
  } catch {
    return false;
  }
}

function resizePhotoToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Selected file is not a valid image.'));
      img.onload = () => {
        const size = 256;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = Math.max(0, (img.height - minSide) * 0.25);
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        resolve(canvas.toDataURL('image/jpeg', 0.86));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

interface OperatorPhotoFrameProps {
  photoUrl: string | null;
  operatorName: string;
  compact?: boolean;
  editable?: boolean;
  onTriggerUpload: () => void;
  onRemovePhoto: () => void;
}

function OperatorPhotoFrame({
  photoUrl,
  operatorName,
  compact = false,
  editable = true,
  onTriggerUpload,
  onRemovePhoto,
}: OperatorPhotoFrameProps) {
  const { theme } = useTelemetry();
  const isDayTheme = theme === 'light';
  const frameSize = compact ? 'w-20 h-20' : 'w-24 h-24 sm:w-28 sm:h-28';
  const removeTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [isRemovingPhoto, setIsRemovingPhoto] = useState(false);

  useEffect(() => {
    setIsRemovingPhoto(false);
  }, [photoUrl]);

  useEffect(
    () => () => {
      clearTimeout(removeTimerRef.current);
    },
    []
  );

  const showPlaceholder = !photoUrl || isRemovingPhoto;

  return (
    <div className="flex items-center gap-4">
      <div className="relative shrink-0 group">
        <button
          type="button"
          onClick={
            editable
              ? () => {
                  clearTimeout(removeTimerRef.current);
                  setIsRemovingPhoto(false);
                  onTriggerUpload();
                }
              : undefined
          }
          disabled={!editable}
          aria-label={photoUrl && !isRemovingPhoto ? 'Change operator photo' : 'Add operator photo'}
          className={`${frameSize} rounded-2xl overflow-hidden border ${showPlaceholder ? 'border-[var(--ongc-border-strong)] border-dashed' : 'border-[var(--ongc-border-strong)] border-solid'
            } bg-[var(--ongc-bg-soft)] flex items-center justify-center relative transition-colors duration-300 ${editable ? 'hover:border-[var(--ongc-coral)] cursor-pointer' : 'cursor-default'
            }`}
        >
          <div
            aria-hidden={!showPlaceholder}
            className={`absolute inset-0 flex flex-col items-center justify-center text-center p-2 gap-1 transition-all duration-[900ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
              showPlaceholder ? 'opacity-100 scale-100' : 'opacity-0 scale-95 pointer-events-none'
            }`}
          >
            <User className="w-6 h-6 text-[var(--ongc-coral)] opacity-85" aria-hidden="true" />
            <span className="text-[11px] font-sans font-medium text-[var(--ongc-muted)]">
              Add Photo
            </span>
          </div>
          {photoUrl && (
            <img
              src={photoUrl}
              alt={`${operatorName} operator portrait`}
              className={`relative w-full h-full object-cover object-top transition-all duration-[900ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                isRemovingPhoto
                  ? 'opacity-0 scale-[0.86] -translate-y-1 blur-[3px] pointer-events-none'
                  : 'opacity-100 scale-100 translate-y-0 blur-0'
              }`}
            />
          )}

          {/* Architectural corner accents */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-1.5 left-1.5 w-2 h-2 border-t border-l border-[var(--ongc-coral)]"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-1.5 right-1.5 w-2 h-2 border-b border-r border-[var(--ongc-coral)]"
          />
        </button>

        {editable && (
          <button
            type="button"
            onClick={onTriggerUpload}
            aria-label={photoUrl ? 'Change operator photo' : 'Upload operator photo'}
            className="absolute -bottom-1.5 -right-1.5 w-7 h-7 rounded-full border border-[var(--ongc-border-strong)] bg-[var(--ongc-card-elevated)] text-[var(--ongc-ink)] hover:border-[var(--ongc-coral)] hover:text-[var(--ongc-coral)] flex items-center justify-center shadow-md cursor-pointer transition-colors"
          >
            <Camera className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        )}
      </div>

      <div className="space-y-1.5 min-w-0">
        <div className="text-xs font-medium text-[var(--ongc-coral)]">
          Operator Identity Frame
        </div>
        <div className="text-sm font-semibold text-[var(--ongc-ink)] truncate">
          {operatorName.trim() || 'Operator Identity'}
        </div>
        <div className="text-xs text-[var(--ongc-muted)] transition-opacity duration-200">
          {!photoUrl
            ? 'No photo provided — click Add Photo to upload'
            : isRemovingPhoto
              ? 'Removing profile photo...'
              : 'Profile photo attached'}
        </div>
        {editable && (
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <button
              type="button"
              onClick={() => {
                clearTimeout(removeTimerRef.current);
                setIsRemovingPhoto(false);
                onTriggerUpload();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs border border-[var(--ongc-border-strong)] bg-[var(--ongc-bg-soft)] text-[var(--ongc-ink)] hover:border-[var(--ongc-coral)] cursor-pointer transition-colors"
            >
              <Camera className="w-3 h-3 text-[var(--ongc-coral)]" aria-hidden="true" />
              {photoUrl && !isRemovingPhoto ? 'Adjust / Change Photo' : 'Add Photo'}
            </button>
            {photoUrl && (
              <FoldSend
                onSend={() => {
                  clearTimeout(removeTimerRef.current);
                }}
                onFlyStart={() => {
                  clearTimeout(removeTimerRef.current);
                  setIsRemovingPhoto(true);
                }}
                onError={() => {
                  clearTimeout(removeTimerRef.current);
                  setIsRemovingPhoto(false);
                }}
                onSuccess={() => {
                  clearTimeout(removeTimerRef.current);
                  setIsRemovingPhoto(true);
                  removeTimerRef.current = setTimeout(() => {
                    onRemovePhoto();
                  }, 280);
                }}
                label="Remove"
                pendingLabel="Removing"
                successLabel="Removed"
                retryLabel="Try again"
                background={isDayTheme ? '#60a5fa' : '#f87171'}
                borderColor="transparent"
                color="#000000"
                successColor="#000000"
                errorColor="#000000"
                width={108}
                height={28}
                radius={14}
                foldDuration={680}
                flightDuration={1020}
                resetDelay={900}
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export function LoginPage() {
  const { login, signUp, user, logout, theme } = useTelemetry();
  const isObsidian = theme === 'obsidian';
  const navigate = useNavigate();

  const [portalView, setPortalView] = useState<PortalView>(user ? 'VERIFIED' : 'WELCOME');
  const [employeeId, setEmployeeId] = useState(user?.employeeId ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [fullName, setFullName] = useState(user?.name ?? '');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [role, setRole] = useState<UserRole>(user?.role ?? 'Production Engineer');
  const [shift, setShift] = useState<ShiftName>(user?.shift ?? 'Shift B (14:00–22:00)');
  const [assetScope, setAssetScope] = useState(user?.assetScope ?? 'Mumbai Offshore & Mehsana');
  const [photoUrl, setPhotoUrl] = useState<string | null>(() => {
    if (!user) return null;
    return findStoredProfile(user.employeeId, user.email)?.photoUrl ?? null;
  });
  const [photoDirty, setPhotoDirty] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [passwordPopup, setPasswordPopup] = useState<LiquidGlassPasswordError | null>(null);
  const [noticeMsg, setNoticeMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const [heroReplayTick, setHeroReplayTick] = useState(0);
  const [autofillShield, setAutofillShield] = useState(true);
  const [rosterPresets, setRosterPresets] = useState<PresetProfile[]>(() =>
    isSupabaseConfigured ? [] : PRESET_PROFILES
  );
  const [rosterVersion, setRosterVersion] = useState(0);
  const [changePwdOpen, setChangePwdOpen] = useState(false);
  const [pwdDialogMode, setPwdDialogMode] = useState<'change' | 'forgot'>('change');

  const unlockAutofillField = (e: React.SyntheticEvent<HTMLInputElement>) => {
    e.currentTarget.readOnly = false;
    if (autofillShield) setAutofillShield(false);
  };

  const fileInputRef = useRef<HTMLInputElement>(null);
  const resetDialogRef = useRef<HTMLDialogElement>(null);
  const accessDialogRef = useRef<HTMLDialogElement>(null);
  const submittingRef = useRef(false);
  const rosterSyncedRef = useRef(false);
  const photoBackfillAttemptedRef = useRef<Set<string>>(new Set());
  const passwordPopupSeqRef = useRef(0);
  const passwordInputRef = useRef<HTMLInputElement>(null);
  const passwordWrapRef = useRef<HTMLDivElement>(null);

  const showInvalidPasswordPopup = (title: string, subtitle: string) => {
    passwordPopupSeqRef.current += 1;
    setPasswordPopup({ id: passwordPopupSeqRef.current, title, subtitle });
    const wrap = passwordWrapRef.current;
    if (
      wrap &&
      !(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false)
    ) {
      wrap.classList.remove('ongc-liquid-input-recoil');
      void wrap.offsetWidth;
      wrap.classList.add('ongc-liquid-input-recoil');
    }
  };

  const clearPasswordPopup = () => {
    setPasswordPopup(null);
  };

  // Sync Quick Operator Presets & local cache live with Supabase public.user_present
  useEffect(() => {
    if (!isSupabaseConfigured) return undefined;
    let active = true;

    const syncRoster = async () => {
      const res = await fetchUserPresentRoster();
      if (!active) return;
      if (res.migrationNeeded || res.error) {
        if (!rosterSyncedRef.current) setRosterPresets(PRESET_PROFILES);
        return;
      }

      if (!submittingRef.current) {
        const localChanged = syncLocalProfilesWithRoster(res.records);
        if (localChanged) {
          setRosterVersion((v) => v + 1);
        }

        // Automatically backfill any pre-existing localStorage photos into Supabase Storage + user_present
        const byId = new Map<string, UserPresentRecord>();
        for (const r of res.records) {
          const rid = (r.employee_id ?? '').trim().toUpperCase();
          if (rid) byId.set(rid, r);
        }
        const pendingUploads = new Map<string, string>();
        const localMap = readProfileMap();
        for (const entry of Object.values(localMap)) {
          const eid = (entry?.employeeId ?? '').trim().toUpperCase();
          const url = entry?.photoUrl ?? '';
          if (!eid || !url.startsWith('data:image/')) continue;
          if (photoBackfillAttemptedRef.current.has(eid)) continue;
          const remote = byId.get(eid);
          if (!remote || !('photo_url' in remote)) continue;
          if ((remote.photo_url ?? '').trim()) continue;
          pendingUploads.set(eid, url);
        }

        if (pendingUploads.size > 0) {
          for (const eid of pendingUploads.keys()) {
            photoBackfillAttemptedRef.current.add(eid);
          }
          void (async () => {
            let syncedCount = 0;
            for (const [eid, dataUrl] of pendingUploads.entries()) {
              const uploaded = await uploadOperatorPhotoDb(eid, dataUrl);
              if (!uploaded.photoUrl) continue;
              const latest = findStoredProfileById(eid);
              if (latest) {
                saveStoredProfile({
                  ...latest,
                  photoUrl: uploaded.photoUrl,
                  updatedAt: new Date().toISOString(),
                });
                syncedCount += 1;
              }
            }
            if (active && syncedCount > 0) {
              setRosterVersion((v) => v + 1);
            }
          })();
        }
      }

      const activePresets: PresetProfile[] = res.records
        .filter((r) => r.employment_status === 'ACTIVE')
        .map((r) => ({
          role: r.role,
          employeeId: r.employee_id,
          name: r.full_name,
          email: r.email ?? '',
          shift: r.shift,
          assetScope: r.asset_scope,
        }));

      setRosterPresets(activePresets);
      rosterSyncedRef.current = true;
    };

    const handleFocus = () => {
      void syncRoster();
    };

    void syncRoster();
    window.addEventListener('focus', handleFocus);
    const unsub = subscribeToUserPresent(() => {
      void syncRoster();
    });

    return () => {
      active = false;
      window.removeEventListener('focus', handleFocus);
      unsub();
    };
  }, []);

  // Preload & decode Landing hero images while on /login so post-sign-in transition has zero lag
  useEffect(() => {
    void preloadHeroImages();
  }, []);

  // Sync displayed photo strictly to whichever account matches entered Employee ID / Email (and Password when required)
  useEffect(() => {
    if (portalView === 'WELCOME' && !user) {
      if (!photoDirty) setPhotoUrl(null);
      return;
    }
    if (photoDirty) return;

    let cancelled = false;
    const normalizeName = (raw: string) =>
      raw.trim().toLowerCase().replace(/[\s,._-]+/g, '');

    const syncIdentityFrame = async () => {
      const cleanId =
        portalView === 'VERIFIED' || (portalView === 'WELCOME' && user)
          ? (user?.employeeId ?? employeeId).trim().toUpperCase()
          : employeeId.trim().toUpperCase();
      const cleanEmail =
        portalView === 'VERIFIED' || (portalView === 'WELCOME' && user)
          ? (user?.email ?? email).trim().toLowerCase()
          : portalView === 'SIGN_IN'
            ? ''
            : email.trim().toLowerCase();
      const cleanName = normalizeName(fullName);

      if (!cleanId && !cleanEmail) {
        if (!cancelled) setPhotoUrl(null);
        return;
      }

      const remoteById = cleanId
        ? rosterPresets.find((p) => p.employeeId.trim().toUpperCase() === cleanId) ?? null
        : null;
      const byId = cleanId ? findStoredProfileById(cleanId) : null;
      const lookupEmail = cleanEmail || (remoteById?.email ?? '').trim().toLowerCase();
      const rawByEmail = lookupEmail ? findStoredProfileByEmail(lookupEmail) : null;
      const byEmail =
        rawByEmail && (!cleanId || rawByEmail.employeeId === cleanId) ? rawByEmail : null;
      const matchedProfile =
        byId && byEmail ? mergeMatchedProfiles(byId, byEmail) : (byId ?? byEmail);
      if (!matchedProfile) {
        if (!cancelled) setPhotoUrl(null);
        return;
      }

      const idMatches = !cleanId || matchedProfile.employeeId === cleanId;
      const emailMatches =
        !cleanEmail || !matchedProfile.email || matchedProfile.email.toLowerCase() === cleanEmail;
      if (!idMatches || !emailMatches) {
        if (!cancelled) setPhotoUrl(null);
        return;
      }

      const isAuthenticatedAsMatched = Boolean(
        user &&
        (user.employeeId === matchedProfile.employeeId ||
          (user.email && matchedProfile.email && user.email.toLowerCase() === matchedProfile.email.toLowerCase()))
      );

      if (isAuthenticatedAsMatched) {
        if (!cancelled) setPhotoUrl(matchedProfile.photoUrl || byId?.photoUrl || byEmail?.photoUrl || null);
        return;
      }

      const requireEmailMatch = portalView !== 'SIGN_IN';
      if (!cleanId || (requireEmailMatch && !cleanEmail) || !cleanName || !password.trim()) {
        if (!cancelled) setPhotoUrl(null);
        return;
      }

      const enteredHash = await hashOperatorSecret(password);
      if (cancelled) return;

      const credVerified = Boolean(
        matchedProfile.credHash
          ? enteredHash === matchedProfile.credHash
          : password.trim().length > 0
      );

      const storedNameNorm = normalizeName(matchedProfile.name);
      const remoteNameNorm = remoteById ? normalizeName(remoteById.name) : '';
      const nameMatches =
        storedNameNorm === 'operator' ||
        storedNameNorm === cleanName ||
        (remoteNameNorm !== '' && remoteNameNorm === cleanName);
      const allCoreIdentifiersMatch = requireEmailMatch
        ? matchedProfile.employeeId === cleanId &&
        Boolean(matchedProfile.email && matchedProfile.email.toLowerCase() === cleanEmail) &&
        credVerified
        : false;

      if (credVerified && (nameMatches || allCoreIdentifiersMatch)) {
        setPhotoUrl(matchedProfile.photoUrl || byId?.photoUrl || byEmail?.photoUrl || null);
      } else {
        setPhotoUrl(null);
      }
    };

    void syncIdentityFrame();
    return () => {
      cancelled = true;
    };
  }, [portalView, employeeId, email, fullName, password, photoDirty, user, rosterVersion, rosterPresets]);

  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setErrorMsg('Please choose a valid image file (PNG, JPG, or WEBP) for your operator photo.');
      return;
    }
    try {
      const resized = await resizePhotoToDataUrl(file);
      setPhotoUrl(resized);
      setPhotoDirty(true);
      setErrorMsg('');

      // Persist immediately when authenticated OR when modifying a verified existing Employee ID / Email in Sign In
      const activeId = (portalView === 'VERIFIED' || (portalView === 'WELCOME' && user))
        ? (user?.employeeId ?? employeeId)
        : employeeId;
      const activeEmail = (portalView === 'VERIFIED' || (portalView === 'WELCOME' && user))
        ? (user?.email ?? email)
        : email;
      const activeName = (portalView === 'VERIFIED' || (portalView === 'WELCOME' && user))
        ? (user?.name ?? fullName)
        : fullName;

      const byId = activeId.trim() ? findStoredProfileById(activeId) : null;
      const byEmail = activeEmail.trim() ? findStoredProfileByEmail(activeEmail) : null;
      const existing = mergeMatchedProfiles(byId, byEmail);
      const resolvedId = activeId.trim()
        ? activeId.trim().toUpperCase()
        : existing?.employeeId ?? '';

      if (resolvedId) {
        const isAuthenticatedOwner = Boolean(
          user && (user.employeeId === resolvedId || (user.email && existing?.email === user.email))
        );
        const enteredHash = password ? await hashOperatorSecret(password) : '';
        const canUpdateExistingNow =
          isAuthenticatedOwner ||
          (portalView === 'SIGN_IN' &&
            Boolean(existing) &&
            password.trim().length > 0 &&
            (!existing?.credHash || enteredHash === existing.credHash));

        if (canUpdateExistingNow) {
          const targetId = existing?.employeeId ?? resolvedId;
          const targetEmail = activeEmail.trim().toLowerCase() || existing?.email;
          const targetName = activeName.trim() || existing?.name || 'Operator';
          const targetRole = user?.role ?? existing?.role ?? role;
          const targetShift = user?.shift ?? existing?.shift ?? shift;
          const targetScope = user?.assetScope ?? existing?.assetScope ?? assetScope;
          const targetCredHash = existing?.credHash ?? (enteredHash || undefined);

          saveStoredProfile({
            employeeId: targetId,
            email: targetEmail,
            name: targetName,
            role: targetRole,
            shift: targetShift,
            assetScope: targetScope,
            photoUrl: resized,
            credHash: targetCredHash,
            updatedAt: new Date().toISOString(),
          });
          setPhotoDirty(false);

          if (isSupabaseConfigured) {
            setNoticeMsg('Uploading operator photo to Supabase...');
            const uploaded = await uploadOperatorPhotoDb(targetId, resized);
            if (uploaded.photoUrl) {
              setPhotoUrl(uploaded.photoUrl);
              saveStoredProfile({
                employeeId: targetId,
                email: targetEmail,
                name: targetName,
                role: targetRole,
                shift: targetShift,
                assetScope: targetScope,
                photoUrl: uploaded.photoUrl,
                credHash: targetCredHash,
                updatedAt: new Date().toISOString(),
              });
              setNoticeMsg('Operator photo saved to your profile and Supabase user_present.');
              return;
            }
            setNoticeMsg(
              `Operator photo updated locally${uploaded.error ? ` (Supabase sync pending: ${uploaded.error})` : '.'}`
            );
            return;
          }
        }
      }
      setNoticeMsg('Operator photo updated and linked to your profile.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to process selected photo.');
    }
  };

  const handleRemovePhoto = () => {
    const activeId = (portalView === 'VERIFIED' || (portalView === 'WELCOME' && user))
      ? (user?.employeeId ?? employeeId)
      : employeeId;
    const rawEmail = (portalView === 'VERIFIED' || (portalView === 'WELCOME' && user))
      ? (user?.email ?? email)
      : email;
    const activeEmail = rawEmail.trim() || findStoredProfileById(activeId)?.email || '';
    setPhotoUrl(null);
    setPhotoDirty(false);
    clearStoredProfilePhoto(activeId, activeEmail);
    if (isSupabaseConfigured && activeId.trim()) {
      void removeOperatorPhotoDb(activeId).then((res) => {
        if (!res.ok && res.error) {
          setNoticeMsg(`Operator photo removed locally (Supabase sync pending: ${res.error}).`);
        }
      });
    }
    setNoticeMsg('Operator photo removed for this profile.');
  };

  const triggerPhotoUpload = () => {
    fileInputRef.current?.click();
  };

  const openSignInView = () => {
    const keepPresetSelection = !user && noticeMsg.startsWith('Example profile loaded');
    setErrorMsg('');
    clearPasswordPopup();
    if (!keepPresetSelection) {
      setNoticeMsg('');
      if (!user) {
        setFullName('');
        setEmployeeId('');
        setEmail('');
        if (!photoDirty) {
          setPhotoUrl(null);
        }
      }
    }
    setPassword('');
    setShowPass(false);
    setAutofillShield(true);
    setPortalView('SIGN_IN');
    setHeroReplayTick((t) => t + 1);
  };

  const openSignUpView = () => {
    const keepPickedWelcomePhoto = !user && photoDirty;
    setErrorMsg('');
    clearPasswordPopup();
    setNoticeMsg('');
    setFullName('');
    setEmployeeId('');
    setEmail('');
    setPassword('');
    setShowPass(false);
    setAutofillShield(true);
    if (!keepPickedWelcomePhoto) {
      setPhotoDirty(false);
      setPhotoUrl(null);
    }
    setPortalView('SIGN_UP');
    setHeroReplayTick((t) => t + 1);
  };

  const quickFillRole = (preset: PresetProfile) => {
    const existing = findStoredProfile(preset.employeeId, preset.email);
    setPhotoDirty(false);
    setRole(preset.role ?? existing?.role ?? 'Operator');
    if (preset.shift) setShift(preset.shift);
    if (preset.assetScope) setAssetScope(preset.assetScope);
    setEmployeeId(preset.employeeId);
    setFullName(preset.name || existing?.name || '');
    setEmail(preset.email);
    setPassword('');
    setPhotoUrl(null);
    setErrorMsg('');
    clearPasswordPopup();
    setNoticeMsg(`Example profile loaded (${preset.name} · ${preset.employeeId}). Enter password to sign in.`);
  };

  const handleSignInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim() || !employeeId.trim() || !password.trim()) {
      setErrorMsg('Please enter your Operator Name, Employee ID, and password.');
      return;
    }

    setErrorMsg('');
    clearPasswordPopup();
    setSubmitting(true);
    submittingRef.current = true;

    const cleanId = employeeId.trim().toUpperCase();
    const localById = findStoredProfileById(cleanId);
    const cleanEmail = (localById?.email ?? '').trim().toLowerCase();
    const enteredHash = await hashOperatorSecret(password);
    const cleanNameInput = fullName.trim();

    const uniqueness = await validateOperatorIdentityUniqueness({
      mode: 'SIGN_IN',
      employeeId: cleanId,
      email: cleanEmail,
      operatorName: cleanNameInput,
      localById,
      enteredCredHash: enteredHash,
    });

    if (!uniqueness.valid) {
      submittingRef.current = false;
      setSubmitting(false);
      if (!photoDirty) setPhotoUrl(null);
      const msg = uniqueness.error ?? 'Employee ID is invalid or belongs to another operator.';
      if (msg.toLowerCase().includes('invalid password')) {
        setErrorMsg('');
        showInvalidPasswordPopup('Invalid password', `Doesn't match your account · ${cleanId}`);
      } else {
        clearPasswordPopup();
        setErrorMsg(msg);
      }
      return;
    }

    // If this account was deleted from Supabase user_present, clear stale local cache & treat as fresh
    if (uniqueness.deletedFromSupabase) {
      removeStoredProfile(cleanId, cleanEmail);
    }

    const matchedProfile = uniqueness.deletedFromSupabase ? null : localById;
    const authProfile = uniqueness.authoritativeProfile;
    const cleanName = authProfile?.name || cleanNameInput || matchedProfile?.name || 'Operator';
    const finalId = authProfile?.employeeId ?? matchedProfile?.employeeId ?? cleanId;
    const finalEmail =
      authProfile?.email || uniqueness.matchedEmail || matchedProfile?.email || undefined;
    const localByEmail =
      !uniqueness.deletedFromSupabase && finalEmail
        ? findStoredProfileByEmail(finalEmail)
        : null;
    const safeByEmail =
      localByEmail && localByEmail.employeeId === finalId ? localByEmail : null;
    const nextRole = authProfile?.role ?? matchedProfile?.role ?? safeByEmail?.role ?? role;
    const nextShift = authProfile?.shift ?? matchedProfile?.shift ?? safeByEmail?.shift ?? shift;
    const nextScope =
      authProfile?.assetScope ?? matchedProfile?.assetScope ?? safeByEmail?.assetScope ?? assetScope;
    const effectivePhoto = photoDirty
      ? photoUrl
      : (matchedProfile?.photoUrl || safeByEmail?.photoUrl || null);

    setEmployeeId(finalId);
    setFullName(cleanName);
    if (finalEmail) setEmail(finalEmail);
    setRole(nextRole);
    setShift(nextShift);
    setAssetScope(nextScope);
    setPhotoUrl(effectivePhoto);
    setPhotoDirty(false);

    // Store profile photo & password hash strictly under this person's account
    saveStoredProfile({
      employeeId: finalId,
      email: finalEmail,
      name: cleanName,
      role: nextRole,
      shift: nextShift,
      assetScope: nextScope,
      photoUrl: effectivePhoto,
      credHash: matchedProfile?.credHash ?? enteredHash,
      updatedAt: new Date().toISOString(),
    });

    const res = await login(
      {
        employeeId: finalId,
        email: finalEmail,
        name: cleanName,
        role: nextRole,
        shift: nextShift,
        assetScope: nextScope,
      },
      password
    );

    if (isSupabaseConfigured && effectivePhoto && effectivePhoto.startsWith('data:image/')) {
      void uploadOperatorPhotoDb(finalId, effectivePhoto).then((uploaded) => {
        if (!uploaded.photoUrl) return;
        const latest = findStoredProfileById(finalId);
        saveStoredProfile({
          employeeId: finalId,
          email: latest?.email ?? finalEmail,
          name: latest?.name ?? cleanName,
          role: latest?.role ?? nextRole,
          shift: latest?.shift ?? nextShift,
          assetScope: latest?.assetScope ?? nextScope,
          photoUrl: uploaded.photoUrl,
          credHash: latest?.credHash ?? matchedProfile?.credHash ?? enteredHash,
          updatedAt: new Date().toISOString(),
        });
      });
    }

    submittingRef.current = false;
    setSubmitting(false);

    if (res.authError) {
      setNoticeMsg(`Verified terminal session (${finalId}) and logged event.`);
    } else {
      setNoticeMsg(res.authNotice ?? `Authenticated ${cleanName} (${finalId}).`);
    }
    emitAuthMorphToast({
      flow: 'SIGN_IN',
      name: cleanName,
      employeeId: finalId,
      shift: nextShift,
      photoUrl: effectivePhoto,
    });
    navigate('/', { replace: true });
  };

  const handleSignUpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim() || !employeeId.trim() || !email.trim() || !email.includes('@')) {
      setErrorMsg('Please provide your Full Name, Employee ID, and a valid Email ID.');
      return;
    }
    if (password.trim().length < 6) {
      setErrorMsg('');
      showInvalidPasswordPopup('Invalid password', 'Password must be at least 6 characters');
      return;
    }

    setErrorMsg('');
    clearPasswordPopup();
    setSubmitting(true);
    submittingRef.current = true;
    const cleanId = employeeId.trim().toUpperCase();
    const cleanEmail = email.trim().toLowerCase();
    const cleanName = fullName.trim();
    const credHash = await hashOperatorSecret(password);
    const localById = findStoredProfileById(cleanId);
    const localByEmail = findStoredProfileByEmail(cleanEmail);

    const uniqueness = await validateOperatorIdentityUniqueness({
      mode: 'SIGN_UP',
      employeeId: cleanId,
      email: cleanEmail,
      operatorName: cleanName,
      localById,
      localByEmail,
      enteredCredHash: credHash,
    });

    if (!uniqueness.valid) {
      submittingRef.current = false;
      setSubmitting(false);
      setErrorMsg(uniqueness.error ?? 'Employee ID already exists for another operator.');
      return;
    }

    if (uniqueness.deletedFromSupabase) {
      removeStoredProfile(cleanId, cleanEmail);
    }

    const existing = uniqueness.deletedFromSupabase
      ? null
      : mergeMatchedProfiles(localById, localByEmail);
    const effectivePhoto = photoDirty ? photoUrl : (existing?.photoUrl ?? null);

    saveStoredProfile({
      employeeId: cleanId,
      email: cleanEmail,
      name: cleanName,
      role,
      shift,
      assetScope,
      photoUrl: effectivePhoto,
      credHash,
      updatedAt: new Date().toISOString(),
    });
    setPhotoUrl(effectivePhoto);
    setPhotoDirty(false);

    const res = await signUp(
      {
        employeeId: cleanId,
        email: cleanEmail,
        name: cleanName,
        role,
        shift,
        assetScope,
      },
      password
    );

    if (isSupabaseConfigured && effectivePhoto && effectivePhoto.startsWith('data:image/')) {
      void uploadOperatorPhotoDb(cleanId, effectivePhoto).then((uploaded) => {
        if (!uploaded.photoUrl) return;
        const latest = findStoredProfileById(cleanId);
        saveStoredProfile({
          employeeId: cleanId,
          email: latest?.email ?? cleanEmail,
          name: latest?.name ?? cleanName,
          role: latest?.role ?? role,
          shift: latest?.shift ?? shift,
          assetScope: latest?.assetScope ?? assetScope,
          photoUrl: uploaded.photoUrl,
          credHash: latest?.credHash ?? credHash,
          updatedAt: new Date().toISOString(),
        });
      });
    }

    submittingRef.current = false;
    setSubmitting(false);

    if (res.authError) {
      setNoticeMsg(`Registered session profile in Login History (Auth notice: ${res.authError}).`);
    } else {
      setNoticeMsg(res.authNotice ?? `Account registered & verified for ${cleanName} (${cleanId}).`);
    }
    emitAuthMorphToast({
      flow: 'SIGN_UP',
      name: cleanName,
      employeeId: cleanId,
      shift,
      email: cleanEmail,
      photoUrl: effectivePhoto,
    });
    navigate('/', { replace: true });
  };

  const handleSignOut = () => {
    logout();
    setPhotoDirty(false);
    setEmployeeId('');
    setEmail('');
    setFullName('');
    setPassword('');
    setPhotoUrl(null);
    setErrorMsg('');
    clearPasswordPopup();
    setNoticeMsg('Signed out of active terminal session.');
    setPortalView('WELCOME');
  };

  const handleBackdropMove = (e: React.MouseEvent<HTMLElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({ x: nx * 6, y: ny * -4 });
  };

  return (
    <div className="min-h-screen flex flex-col bg-[var(--ongc-bg)] font-sans">
      <WaveContours />
      <TopNavBar transparent={isObsidian} />
      <LiquidGlassErrorPopup
        error={passwordPopup}
        onRetry={() => {
          setPassword('');
          clearPasswordPopup();
          passwordInputRef.current?.focus();
        }}
        onDismiss={clearPasswordPopup}
      />

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handlePhotoSelect}
        className="hidden"
        aria-label="Upload operator portrait photo"
      />

      <section
        onMouseMove={handleBackdropMove}
        onMouseLeave={() => setTilt({ x: 0, y: 0 })}
        className="login-mumbai-theme relative flex-1 flex items-center overflow-hidden bg-[var(--ongc-bg)] text-[var(--ongc-ink)]"
      >
        {/* Blurred Pictorial Mumbai High Offshore Backdrop matching LandingPage theme transitions */}
        <img
          src="/images/login-ongc-mumbai-high.jpg"
          alt=""
          aria-hidden="true"
          className="pointer-events-none select-none absolute inset-0 w-full h-full object-cover object-[42%_48%] transition-transform duration-300 ease-out"
          style={{
            transform: `translate3d(${tilt.x}px, ${tilt.y}px, 0) scale(1.05)`,
            filter: isObsidian
              ? 'blur(2.5px) brightness(0.66) contrast(1.08) saturate(0.95)'
              : 'blur(2.5px) brightness(0.94) contrast(1.05) saturate(1.05)',
          }}
        />

        {/* Directional atmospheric scrims matching Obsidian & Daylight modes */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 transition-opacity duration-700"
          style={{
            background: isObsidian
              ? 'linear-gradient(105deg var(--in-oklab), rgba(9, 15, 22, 0.90) 0%, rgba(11, 18, 25, 0.68) 44%, rgba(12, 19, 27, 0.36) 66%, rgba(9, 15, 22, 0.72) 100%)'
              : 'linear-gradient(105deg var(--in-oklab), rgba(240, 245, 250, 0.92) 0%, rgba(240, 245, 250, 0.70) 44%, rgba(235, 241, 247, 0.32) 66%, rgba(240, 245, 250, 0.72) 100%)',
          }}
        />

        <main className="relative z-10 flex-1 max-w-[1320px] w-full mx-auto px-4 sm:px-8 py-12 lg:py-16 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center overflow-x-clip">
          {/* Left Hero Identity Column in standard uniform text formatting */}
          <RevealBlock dir="left" delayMs={0} className="lg:col-span-6 space-y-6">
            <div className="inline-flex items-center gap-4">
              <OngcLogo inverse={isObsidian} />
              <span className="h-6 w-px bg-[var(--ongc-border-strong)]" aria-hidden="true" />
              <span className="text-xs font-medium text-[var(--ongc-coral)]">
                Operator Access Portal
              </span>
            </div>

            <h1 className="font-sans text-3xl sm:text-4xl font-semibold tracking-normal leading-tight text-[var(--ongc-ink)]">
              <HeroKineticText
                text="Verify Identity."
                mode="word"
                replayTick={heroReplayTick}
                startDelayMs={60}
                stepDelayMs={45}
                durationMs={450}
              />
              <br />
              <span className="text-[var(--ongc-coral)]">
                <HeroKineticText
                  text="Enter Telemetry"
                  mode="word"
                  replayTick={heroReplayTick}
                  startDelayMs={160}
                  stepDelayMs={45}
                  durationMs={450}
                />
              </span>{' '}
              <HeroKineticText
                text="Console"
                mode="word"
                replayTick={heroReplayTick}
                startDelayMs={260}
                stepDelayMs={45}
                durationMs={450}
              />
            </h1>

            <p className="text-sm text-[var(--ongc-muted)] leading-relaxed max-w-lg">
              Sign in with your ONGC Email ID or Employee ID and password, attach your operator portrait frame for visual identification, or create a new shift account — all authenticated sessions stream live to the portal ledger.
            </p>

            {/* Quick Role Presets */}
            <div className="pt-3 border-t border-[var(--ongc-border)] space-y-2.5">
              <div className="text-xs font-medium text-[var(--ongc-dim)]">
                Quick Operator Presets
              </div>
              <div className="flex flex-wrap gap-2">
                {rosterPresets.map((preset) => (
                  <button
                    key={preset.employeeId}
                    type="button"
                    onClick={() => quickFillRole(preset)}
                    className={`px-3.5 py-1.5 rounded-full text-xs border backdrop-blur-md transition-colors cursor-pointer ${employeeId === preset.employeeId
                      ? 'border-[var(--ongc-coral)] bg-[var(--ongc-coral-soft)] text-[var(--ongc-ink)] font-medium'
                      : 'border-[var(--ongc-border)] bg-[var(--ongc-card)] text-[var(--ongc-ink)] hover:border-[var(--ongc-coral)]'
                      }`}
                  >
                    {preset.name} · {preset.role}
                  </button>
                ))}
                <Link
                  to="/login-history"
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs border border-[var(--ongc-border-strong)] bg-[var(--ongc-card)] text-[var(--ongc-ink)] hover:border-[var(--ongc-coral)] transition-colors"
                >
                  <History className="w-3.5 h-3.5 text-[var(--ongc-coral)]" aria-hidden="true" />
                  Live Login History
                </Link>
              </div>
            </div>

            <div className="flex items-start gap-3 text-xs text-[var(--ongc-muted)] max-w-lg">
              <ShieldCheck className="w-4 h-4 text-[var(--ongc-coral)] shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                Every sign-up, login, alarm acknowledgement, and choke adjustment is stamped with your verified Employee ID and shift timestamp.
              </span>
            </div>
          </RevealBlock>

          {/* Right Interactive Auth Stage (WELCOME -> SIGN_IN / SIGN_UP -> VERIFIED) */}
          <RevealBlock dir="right" delayMs={100} className="lg:col-span-6">
            <div className="p-6 sm:p-8 ongc-panel space-y-6 transition-all duration-500">
              {/* Top Brand Strip inside Interactive Auth Card */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--ongc-border)] pb-4">
                <div className="flex items-center gap-3">
                  <OngcLogo compact inverse={isObsidian} />
                  <div>
                    <h2 className="font-sans text-lg font-semibold tracking-normal text-[var(--ongc-ink)]">
                      {portalView === 'WELCOME' && 'ONGC Portal Authentication'}
                      {portalView === 'SIGN_IN' && 'Sign In to ONGC Portal'}
                      {portalView === 'SIGN_UP' && 'Create ONGC Operator Account'}
                      {portalView === 'VERIFIED' && 'Identity Verified in Portal'}
                    </h2>
                    <p className="text-xs text-[var(--ongc-muted)] inline-flex items-center gap-2 mt-0.5">
                      <span
                        aria-hidden="true"
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{
                          backgroundColor: user ? 'var(--ongc-status-ok)' : 'var(--ongc-dim)',
                        }}
                      />
                      {user
                        ? `Active: ${user.name} (${user.employeeId} · ${user.shift})`
                        : 'Awaiting operator sign-in verification'}
                    </p>
                  </div>
                </div>

                {portalView !== 'WELCOME' && (
                  <button
                    type="button"
                    onClick={() => {
                      setErrorMsg('');
                      clearPasswordPopup();
                      setNoticeMsg('');
                      if (!user) {
                        setPhotoDirty(false);
                        setPhotoUrl(null);
                        setEmployeeId('');
                        setEmail('');
                        setFullName('');
                        setPassword('');
                      }
                      setPortalView('WELCOME');
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs border border-[var(--ongc-border-strong)] text-[var(--ongc-muted)] hover:text-[var(--ongc-ink)] cursor-pointer transition-colors"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                    Overview
                  </button>
                )}
              </div>

              {errorMsg && (
                <div
                  role="alert"
                  className="p-3 rounded-lg border text-xs font-medium"
                  style={{
                    borderColor: 'rgba(248, 113, 113, 0.4)',
                    color: 'var(--ongc-status-crit)',
                    backgroundColor: 'rgba(248, 113, 113, 0.08)',
                  }}
                >
                  {errorMsg}
                </div>
              )}

              {noticeMsg && !errorMsg && (
                <p
                  role="status"
                  className="px-3 py-2 rounded-lg border border-[var(--ongc-border)] bg-[var(--ongc-bg-soft)] text-xs font-medium text-[var(--ongc-status-ok)]"
                >
                  {noticeMsg}
                </p>
              )}

              {/* VIEW 1: WELCOME GATEWAY WITH PHOTO FRAME + SIGN IN / SIGN UP CHOICE */}
              {portalView === 'WELCOME' && (
                <div className="space-y-6">
                  <div className="p-4 rounded-xl border border-[var(--ongc-border)] bg-[var(--ongc-bg-soft)]/70">
                    <OperatorPhotoFrame
                      photoUrl={user || photoDirty ? photoUrl : null}
                      operatorName={user ? user.name : fullName}
                      editable
                      onTriggerUpload={triggerPhotoUpload}
                      onRemovePhoto={handleRemovePhoto}
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div className="p-3.5 rounded-xl border border-[var(--ongc-border)] bg-[var(--ongc-bg-soft)]/40">
                      <div className="text-xs font-medium text-[var(--ongc-dim)]">
                        Operator Name
                      </div>
                      <div className="font-semibold text-sm text-[var(--ongc-ink)] mt-1">
                        {user ? user.name : 'Not signed in'}
                      </div>
                      <div className="text-xs text-[var(--ongc-muted)] mt-0.5 truncate">
                        {user
                          ? user.email || user.employeeId
                          : 'e.g. s.dutta@ongc.co.in · ONGC-104892'}
                      </div>
                    </div>
                    <div className="p-3.5 rounded-xl border border-[var(--ongc-border)] bg-[var(--ongc-bg-soft)]/40">
                      <div className="text-xs font-medium text-[var(--ongc-dim)]">
                        Shift &amp; Clearance
                      </div>
                      <div className="font-semibold text-sm text-[var(--ongc-ink)] mt-1">
                        {role}
                      </div>
                      <div className="text-xs text-[var(--ongc-muted)] mt-0.5 truncate">
                        {shift}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <button
                      type="button"
                      onClick={openSignInView}
                      className="inline-flex items-center gap-2.5 px-6 py-3 rounded-full text-xs font-semibold cursor-pointer transition-transform hover:scale-[1.02]"
                      style={{ backgroundColor: 'var(--ongc-cream)', color: 'var(--ongc-cream-ink)' }}
                    >
                      <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                      Sign In
                      <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>

                    <button
                      type="button"
                      onClick={openSignUpView}
                      className="inline-flex items-center gap-2 px-5 py-3 rounded-full text-xs font-semibold border border-[var(--ongc-coral)] bg-[var(--ongc-coral-soft)] text-[var(--ongc-ink)] hover:brightness-110 cursor-pointer transition-all"
                    >
                      <UserPlus className="w-3.5 h-3.5 text-[var(--ongc-coral)]" aria-hidden="true" />
                      Sign Up
                    </button>

                    {user && (
                      <button
                        type="button"
                        onClick={handleSignOut}
                        className="ml-auto inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full text-xs font-medium border border-[var(--ongc-border-strong)] text-[var(--ongc-muted)] hover:text-[var(--ongc-ink)] cursor-pointer"
                      >
                        <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                        Sign Out
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* VIEW 2: DEDICATED INTERACTIVE SIGN-IN FORM */}
              {portalView === 'SIGN_IN' && (
                <form onSubmit={handleSignInSubmit} autoComplete="off" className="space-y-5">
                  <div className="p-3.5 rounded-xl border border-[var(--ongc-border)] bg-[var(--ongc-bg-soft)]/60">
                    <OperatorPhotoFrame
                      photoUrl={photoUrl}
                      operatorName={fullName}
                      compact
                      editable
                      onTriggerUpload={triggerPhotoUpload}
                      onRemovePhoto={handleRemovePhoto}
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label htmlFor="signin-name" className="block text-xs font-medium">
                        Operator Name <span aria-hidden="true" className="text-[var(--ongc-coral)]">*</span>
                      </label>
                      <input
                        id="signin-name"
                        name="ongc_signin_name"
                        type="text"
                        autoComplete="off"
                        required
                        autoFocus
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="e.g. S. Dutta"
                        className="w-full px-3.5 py-2.5 text-sm ongc-field"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label htmlFor="signin-id" className="block text-xs font-medium">
                        Employee ID <span aria-hidden="true" className="text-[var(--ongc-coral)]">*</span>
                      </label>
                      <input
                        id="signin-id"
                        name="ongc_signin_id"
                        type="text"
                        autoComplete="off"
                        autoCapitalize="characters"
                        spellCheck={false}
                        readOnly={autofillShield}
                        onFocus={unlockAutofillField}
                        onPointerDown={unlockAutofillField}
                        required
                        value={employeeId}
                        onChange={(e) => setEmployeeId(e.target.value)}
                        placeholder="e.g. ONGC-104892"
                        className="w-full px-3.5 py-2.5 text-sm ongc-field"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label htmlFor="signin-pass" className="block text-xs font-medium">
                        Password <span aria-hidden="true" className="text-[var(--ongc-coral)]">*</span>
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setPwdDialogMode('forgot');
                          setChangePwdOpen(true);
                        }}
                        className="text-xs text-[var(--ongc-muted)] hover:text-[var(--ongc-ink)] cursor-pointer"
                      >
                        Forgot Password?
                      </button>
                    </div>
                    <div ref={passwordWrapRef} className="relative">
                      <input
                        ref={passwordInputRef}
                        id="signin-pass"
                        name="ongc_signin_secret"
                        type={showPass ? 'text' : 'password'}
                        autoComplete="new-password"
                        readOnly={autofillShield}
                        onFocus={() => setAutofillShield(false)}
                        onPointerDown={() => setAutofillShield(false)}
                        required
                        aria-invalid={passwordPopup ? 'true' : undefined}
                        data-invalid={passwordPopup ? 'true' : 'false'}
                        value={password}
                        onChange={(e) => {
                          setPassword(e.target.value);
                          if (passwordPopup) clearPasswordPopup();
                        }}
                        placeholder="Enter your password"
                        className="w-full px-3.5 py-2.5 pr-11 text-sm ongc-field"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPass((v) => !v)}
                        aria-pressed={showPass}
                        aria-label={showPass ? 'Hide password' : 'Show password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-[var(--ongc-muted)] hover:text-[var(--ongc-ink)] cursor-pointer"
                      >
                        {showPass ? <EyeOff className="w-4 h-4" aria-hidden="true" /> : <Eye className="w-4 h-4" aria-hidden="true" />}
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label htmlFor="signin-role" className="block text-xs font-medium">
                        Assigned Role
                      </label>
                      <select
                        id="signin-role"
                        value={role}
                        onChange={(e) => setRole(e.target.value as UserRole)}
                        className="w-full px-3 py-2 text-sm ongc-field"
                      >
                        {ROLES.map((r) => (
                          <option key={r} value={r}>
                            {r}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <label htmlFor="signin-shift" className="block text-xs font-medium">
                        Operational Shift
                      </label>
                      <select
                        id="signin-shift"
                        value={shift}
                        onChange={(e) => setShift(e.target.value as ShiftName)}
                        className="w-full px-3 py-2 text-sm ongc-field"
                      >
                        {SHIFTS.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
                    <button
                      type="submit"
                      disabled={submitting}
                      className="inline-flex items-center gap-2.5 px-6 py-2.5 rounded-full text-xs font-semibold cursor-pointer transition-transform hover:scale-[1.02] disabled:opacity-60"
                      style={{ backgroundColor: 'var(--ongc-cream)', color: 'var(--ongc-cream-ink)' }}
                    >
                      {submitting ? 'Verifying...' : 'Confirm & Authenticate'}
                      <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={openSignUpView}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs border border-[var(--ongc-coral)] text-[var(--ongc-coral)] hover:bg-[var(--ongc-coral-soft)] cursor-pointer transition-colors"
                      >
                        <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                        Sign Up Instead
                      </button>
                      <button
                        type="button"
                        onClick={() => accessDialogRef.current?.showModal()}
                        aria-label="Request Asset Access"
                        className="p-2 rounded-full border border-[var(--ongc-border-strong)] text-[var(--ongc-muted)] hover:text-[var(--ongc-ink)] cursor-pointer"
                      >
                        <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </form>
              )}

              {/* VIEW 3: DEDICATED SIGN-UP REGISTRATION FORM */}
              {portalView === 'SIGN_UP' && (
                <form onSubmit={handleSignUpSubmit} autoComplete="off" className="space-y-4">
                  <div className="p-3.5 rounded-xl border border-[var(--ongc-border)] bg-[var(--ongc-bg-soft)]/60">
                    <OperatorPhotoFrame
                      photoUrl={photoUrl}
                      operatorName={fullName}
                      compact
                      editable
                      onTriggerUpload={triggerPhotoUpload}
                      onRemovePhoto={handleRemovePhoto}
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label htmlFor="signup-name" className="block text-xs font-medium">
                        Operator Name <span aria-hidden="true" className="text-[var(--ongc-coral)]">*</span>
                      </label>
                      <input
                        id="signup-name"
                        name="ongc_signup_name"
                        type="text"
                        autoComplete="off"
                        required
                        autoFocus
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="e.g. S. Dutta"
                        className="w-full px-3.5 py-2 text-sm ongc-field"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label htmlFor="signup-id" className="block text-xs font-medium">
                        Employee ID <span aria-hidden="true" className="text-[var(--ongc-coral)]">*</span>
                      </label>
                      <input
                        id="signup-id"
                        name="ongc_signup_id"
                        type="text"
                        autoComplete="off"
                        autoCapitalize="characters"
                        readOnly={autofillShield}
                        onFocus={unlockAutofillField}
                        onPointerDown={unlockAutofillField}
                        required
                        value={employeeId}
                        onChange={(e) => setEmployeeId(e.target.value)}
                        placeholder="e.g. ONGC-104892"
                        className="w-full px-3.5 py-2 text-sm ongc-field"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label htmlFor="signup-email" className="block text-xs font-medium">
                        Official Email ID <span aria-hidden="true" className="text-[var(--ongc-coral)]">*</span>
                      </label>
                      <input
                        id="signup-email"
                        name="ongc_signup_email"
                        type="email"
                        autoComplete="off"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="e.g. s.dutta@ongc.co.in"
                        className="w-full px-3.5 py-2 text-sm ongc-field"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label htmlFor="signup-pass" className="block text-xs font-medium">
                        Create Password <span aria-hidden="true" className="text-[var(--ongc-coral)]">*</span>
                      </label>
                      <div ref={passwordWrapRef} className="relative">
                        <input
                          ref={passwordInputRef}
                          id="signup-pass"
                          name="ongc_signup_secret"
                          type={showPass ? 'text' : 'password'}
                          autoComplete="new-password"
                          readOnly={autofillShield}
                          onFocus={unlockAutofillField}
                          onPointerDown={unlockAutofillField}
                          required
                          minLength={6}
                          aria-invalid={passwordPopup ? 'true' : undefined}
                          data-invalid={passwordPopup ? 'true' : 'false'}
                          value={password}
                          onChange={(e) => {
                            setPassword(e.target.value);
                            if (passwordPopup) clearPasswordPopup();
                          }}
                          placeholder="Min. 6 characters"
                          className="w-full px-3.5 py-2 pr-10 text-sm ongc-field"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPass((v) => !v)}
                          aria-pressed={showPass}
                          aria-label={showPass ? 'Hide password' : 'Show password'}
                          className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-[var(--ongc-muted)] hover:text-[var(--ongc-ink)] cursor-pointer"
                        >
                          {showPass ? <EyeOff className="w-4 h-4" aria-hidden="true" /> : <Eye className="w-4 h-4" aria-hidden="true" />}
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="space-y-1.5">
                      <label htmlFor="signup-role" className="block text-xs font-medium">
                        Role
                      </label>
                      <select
                        id="signup-role"
                        value={role}
                        onChange={(e) => setRole(e.target.value as UserRole)}
                        className="w-full px-3 py-2 text-sm ongc-field"
                      >
                        {ROLES.map((r) => (
                          <option key={r} value={r}>
                            {r}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <label htmlFor="signup-shift" className="block text-xs font-medium">
                        Shift
                      </label>
                      <select
                        id="signup-shift"
                        value={shift}
                        onChange={(e) => setShift(e.target.value as ShiftName)}
                        className="w-full px-3 py-2 text-sm ongc-field"
                      >
                        {SHIFTS.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <label htmlFor="signup-scope" className="block text-xs font-medium">
                        Asset Scope
                      </label>
                      <select
                        id="signup-scope"
                        value={assetScope}
                        onChange={(e) => setAssetScope(e.target.value)}
                        className="w-full px-3 py-2 text-sm ongc-field"
                      >
                        <option value="Mumbai Offshore & Mehsana">All Stations</option>
                        <option value="Platform BH-N4">Platform BH-N4</option>
                        <option value="GGS Mehsana-02">GGS Mehsana-02</option>
                      </select>
                    </div>
                  </div>

                  <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
                    <button
                      type="submit"
                      disabled={submitting}
                      className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full text-xs font-semibold cursor-pointer transition-transform hover:scale-[1.02] disabled:opacity-60"
                      style={{ backgroundColor: 'var(--ongc-cream)', color: 'var(--ongc-cream-ink)' }}
                    >
                      {submitting ? 'Registering...' : 'Confirm Sign Up & Register'}
                      <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>

                    <button
                      type="button"
                      onClick={openSignInView}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs border border-[var(--ongc-border-strong)] text-[var(--ongc-muted)] hover:text-[var(--ongc-ink)] cursor-pointer transition-colors"
                    >
                      Already registered? Sign In
                    </button>
                  </div>
                </form>
              )}

              {/* VIEW 4: VERIFIED OPERATOR FRAME + EASY TRANSITION TO DASHBOARD OR SIGN UP */}
              {portalView === 'VERIFIED' && (
                <div className="space-y-6">
                  <div className="p-5 rounded-xl border border-[var(--ongc-status-ok)]/40 bg-[var(--ongc-bg-soft)]/80 space-y-4">
                    <div className="flex items-center justify-between gap-3">
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--ongc-status-ok)]">
                        <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                        Authenticated Session Active
                      </span>
                      <span className="text-xs font-medium text-[var(--ongc-dim)]">
                        {user?.employeeId ?? employeeId}
                      </span>
                    </div>

                    <OperatorPhotoFrame
                      photoUrl={photoUrl}
                      operatorName={user?.name ?? fullName}
                      editable
                      onTriggerUpload={triggerPhotoUpload}
                      onRemovePhoto={handleRemovePhoto}
                    />

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[var(--ongc-border)] text-xs">
                      <div>
                        <span className="text-[var(--ongc-dim)] block font-medium">Email / ID</span>
                        <span className="font-medium text-[var(--ongc-ink)]">
                          {user?.email ?? email ?? user?.employeeId ?? employeeId}
                        </span>
                      </div>
                      <div>
                        <span className="text-[var(--ongc-dim)] block font-medium">Role · Shift</span>
                        <span className="font-medium text-[var(--ongc-ink)]">
                          {user?.role ?? role} · {user?.shift ?? shift}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => navigate('/')}
                      className="inline-flex items-center gap-2.5 px-6 py-2.5 rounded-full text-xs font-semibold cursor-pointer transition-transform hover:scale-[1.02]"
                      style={{ backgroundColor: 'var(--ongc-cream)', color: 'var(--ongc-cream-ink)' }}
                    >
                      Open Landing Hero
                      <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>

                    <button
                      type="button"
                      onClick={openSignUpView}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full text-xs font-medium border border-[var(--ongc-coral)] text-[var(--ongc-coral)] hover:bg-[var(--ongc-coral-soft)] cursor-pointer transition-colors"
                    >
                      <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                      Sign Up Operator
                    </button>

                    <Link
                      to="/login-history"
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full text-xs border border-[var(--ongc-border-strong)] text-[var(--ongc-ink)] hover:border-[var(--ongc-coral)] transition-colors"
                    >
                      <History className="w-3.5 h-3.5 text-[var(--ongc-coral)]" aria-hidden="true" />
                      Login History
                    </Link>

                    <button
                      type="button"
                      onClick={() => {
                        setPwdDialogMode('change');
                        setChangePwdOpen(true);
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full text-xs border border-[var(--ongc-border-strong)] text-[var(--ongc-ink)] hover:border-[var(--ongc-coral)] cursor-pointer transition-colors"
                    >
                      <KeyRound className="w-3.5 h-3.5 text-[var(--ongc-coral)]" aria-hidden="true" />
                      Change Password
                    </button>

                    <button
                      type="button"
                      onClick={handleSignOut}
                      className="ml-auto inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-medium text-[var(--ongc-muted)] hover:text-[var(--ongc-status-crit)] cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                      Sign Out
                    </button>
                  </div>
                </div>
              )}
            </div>
          </RevealBlock>
        </main>

        {/* Native Accessible Modals */}
        <ChangePasswordOtpDialog
          open={changePwdOpen}
          onClose={() => setChangePwdOpen(false)}
          mode={pwdDialogMode}
          autoSendOnOpen={pwdDialogMode === 'forgot'}
          employeeId={(pwdDialogMode === 'forgot' ? employeeId : (user?.employeeId ?? employeeId)).trim().toUpperCase()}
          operatorName={(pwdDialogMode === 'forgot' ? fullName : (user?.name ?? fullName)).trim() || 'Operator'}
          email={
            (
              pwdDialogMode === 'forgot'
                ? findStoredProfileById(employeeId.trim().toUpperCase())?.email || ''
                : user?.email ||
                  email ||
                  findStoredProfileById((user?.employeeId ?? employeeId).trim().toUpperCase())?.email ||
                  ''
            )
              .trim()
              .toLowerCase()
          }
          role={pwdDialogMode === 'forgot' ? role : (user?.role ?? role)}
          shift={pwdDialogMode === 'forgot' ? shift : (user?.shift ?? shift)}
          assetScope={pwdDialogMode === 'forgot' ? assetScope : (user?.assetScope ?? assetScope)}
          onResolveProfileByEmployeeId={async (empId) => {
            const cleanId = empId.trim().toUpperCase();
            const local = findStoredProfileById(cleanId);
            const remote = await lookupOperatorByEmployeeIdDb(cleanId);
            if (remote) return remote;
            if (local) {
              return {
                employeeId: local.employeeId,
                email: local.email,
                name: local.name,
                role: local.role,
                shift: local.shift,
                assetScope: local.assetScope,
              };
            }
            return null;
          }}
          onPasswordUpdated={async (newPassword, resolved) => {
            const activeId = (resolved.employeeId || user?.employeeId || employeeId).trim().toUpperCase();
            const existing = findStoredProfileById(activeId);
            const activeEmail = (resolved.email || user?.email || email || existing?.email || '').trim().toLowerCase();
            const newCredHash = await hashOperatorSecret(newPassword);
            saveStoredProfile({
              employeeId: activeId,
              email: activeEmail || undefined,
              name: resolved.operatorName || existing?.name || fullName.trim() || 'Operator',
              role: resolved.role ?? existing?.role ?? role,
              shift: resolved.shift ?? existing?.shift ?? shift,
              assetScope: resolved.assetScope || existing?.assetScope || assetScope,
              photoUrl: existing?.photoUrl ?? photoUrl ?? null,
              credHash: newCredHash,
              updatedAt: new Date().toISOString(),
            });
            if (pwdDialogMode === 'forgot') {
              setEmployeeId(activeId);
              if (!fullName.trim() && resolved.operatorName) setFullName(resolved.operatorName);
              if (activeEmail) setEmail(activeEmail);
            }
            setPassword('');
            setNoticeMsg(
              `Password updated via Gmail OTP${activeEmail ? ` (${activeEmail})` : ''}. Use your new password on your next sign-in.`
            );
          }}
        />

        <dialog
          ref={resetDialogRef}
          aria-labelledby="reset-dialog-title"
          className="m-auto p-6 rounded-2xl border border-[var(--ongc-border-strong)] bg-[var(--ongc-card-elevated)] text-[var(--ongc-ink)] max-w-md w-[92%] backdrop:bg-black/70"
        >
          <h3 id="reset-dialog-title" className="font-sans text-base font-semibold tracking-normal">
            Reset ONGC Operator Credentials
          </h3>
          <p className="text-xs text-[var(--ongc-muted)] mt-2 leading-relaxed">
            Contact your Basin IT / SCADA Control Administrator with Employee ID <span className="font-medium text-[var(--ongc-ink)]">{employeeId.trim() || 'your Employee ID'}</span> for hardware token or SSO password reset.
          </p>
          <div className="mt-5 flex justify-end">
            <button
              type="button"
              onClick={() => resetDialogRef.current?.close()}
              className="px-4 py-1.5 rounded-full text-xs font-semibold cursor-pointer"
              style={{ backgroundColor: 'var(--ongc-cream)', color: 'var(--ongc-cream-ink)' }}
            >
              Close
            </button>
          </div>
        </dialog>

        <dialog
          ref={accessDialogRef}
          aria-labelledby="access-dialog-title"
          className="m-auto p-6 rounded-2xl border border-[var(--ongc-border-strong)] bg-[var(--ongc-card-elevated)] text-[var(--ongc-ink)] max-w-md w-[92%] backdrop:bg-black/70"
        >
          <h3 id="access-dialog-title" className="font-sans text-base font-semibold tracking-normal">
            Request Basin / Platform Clearance
          </h3>
          <p className="text-xs text-[var(--ongc-muted)] mt-2 leading-relaxed">
            Clearance requests route to Plant Management for SCADA read/acknowledge permissions across offshore platforms and onshore GGS stations.
          </p>
          <div className="mt-5 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => accessDialogRef.current?.close()}
              className="px-4 py-1.5 rounded-full text-xs border border-[var(--ongc-border-strong)] text-[var(--ongc-ink)] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                void requestAssetAccessDb(employeeId.trim().toUpperCase(), assetScope);
                accessDialogRef.current?.close();
                setNoticeMsg('Clearance request queued for Plant Admin approval.');
              }}
              className="px-4 py-1.5 rounded-full text-xs font-semibold cursor-pointer"
              style={{ backgroundColor: 'var(--ongc-cream)', color: 'var(--ongc-cream-ink)' }}
            >
              Submit Request
            </button>
          </div>
        </dialog>
      </section>

      <FooterBar />
    </div>
  );
}
