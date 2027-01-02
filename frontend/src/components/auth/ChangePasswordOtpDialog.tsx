import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Info,
  KeyRound,
  MailCheck,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  sendPasswordChangeOtpDb,
  verifyPasswordOtpAndUpdateDb,
} from '@db/supabaseDatabase.ts';
import type { ShiftName, UserRole } from '@core/types/monitoring.ts';

export interface ResolvedOtpOperator {
  employeeId: string;
  email: string;
  operatorName: string;
  role: UserRole;
  shift: ShiftName;
  assetScope: string;
}

interface ChangePasswordOtpDialogProps {
  open: boolean;
  onClose: () => void;
  mode?: 'change' | 'forgot';
  autoSendOnOpen?: boolean;
  email: string;
  employeeId: string;
  operatorName: string;
  role: UserRole;
  shift: ShiftName;
  assetScope: string;
  onResolveProfileByEmployeeId?: (employeeId: string) => Promise<{
    employeeId: string;
    email?: string;
    name?: string;
    role?: UserRole;
    shift?: ShiftName;
    assetScope?: string;
  } | null>;
  onPasswordUpdated: (newPassword: string, resolved: ResolvedOtpOperator) => Promise<void> | void;
}

type Step = 'SEND_OTP' | 'VERIFY_AND_SET' | 'DONE';

const RESEND_COOLDOWN_SEC = 60;
const DEFAULT_OTP_SLOTS = 6;
const MAX_OTP_SLOTS = 8;

export function ChangePasswordOtpDialog({
  open,
  onClose,
  mode = 'change',
  autoSendOnOpen = false,
  email,
  employeeId,
  operatorName,
  role,
  shift,
  assetScope,
  onResolveProfileByEmployeeId,
  onPasswordUpdated,
}: ChangePasswordOtpDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const otpBoxRefs = useRef<Array<HTMLInputElement | null>>([]);
  const autoSentForOpenRef = useRef(false);

  const [step, setStep] = useState<Step>('SEND_OTP');
  const [empIdInput, setEmpIdInput] = useState(employeeId);
  const [resolvedEmail, setResolvedEmail] = useState(email.trim().toLowerCase());
  const [resolvedEmpId, setResolvedEmpId] = useState(employeeId.trim().toUpperCase());
  const [resolvedName, setResolvedName] = useState(operatorName);
  const [resolvedRole, setResolvedRole] = useState<UserRole>(role);
  const [resolvedShift, setResolvedShift] = useState<ShiftName>(shift);
  const [resolvedScope, setResolvedScope] = useState(assetScope);

  const [otp, setOtp] = useState('');
  const [otpSlotCount, setOtpSlotCount] = useState(DEFAULT_OTP_SLOTS);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [otpVerified, setOtpVerified] = useState(false);
  const [busy, setBusy] = useState(false);
  const [resolving, setResolving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [cooldown, setCooldown] = useState(0);

  const isForgot = mode === 'forgot';
  const cleanEmail = resolvedEmail.trim().toLowerCase();
  const hasValidEmail = cleanEmail.includes('@');

  const focusOtpBox = (index: number) => {
    const clamped = Math.max(0, Math.min(index, MAX_OTP_SLOTS - 1));
    otpBoxRefs.current[clamped]?.focus();
  };

  const resolveAndMaybeSend = useCallback(
    async (targetEmpId: string, knownEmail: string, shouldSend: boolean) => {
      const cleanId = targetEmpId.trim().toUpperCase();
      let nextEmail = knownEmail.trim().toLowerCase();
      let nextId = cleanId;
      let nextName = operatorName;
      let nextRole = role;
      let nextShift = shift;
      let nextScope = assetScope;

      if ((!nextEmail || !nextEmail.includes('@')) && cleanId && onResolveProfileByEmployeeId) {
        setResolving(true);
        setErrorMsg('');
        setStatusMsg(`Looking up registered Gmail for ${cleanId}...`);
        const found = await onResolveProfileByEmployeeId(cleanId);
        setResolving(false);

        if (!found) {
          setStatusMsg('');
          setErrorMsg(`Employee ID ${cleanId} was not found. Enter your registered Employee ID and try again.`);
          setStep('SEND_OTP');
          return;
        }
        nextId = found.employeeId.trim().toUpperCase();
        nextEmail = (found.email ?? '').trim().toLowerCase();
        nextName = found.name || nextName;
        nextRole = found.role ?? nextRole;
        nextShift = found.shift ?? nextShift;
        nextScope = found.assetScope || nextScope;

        setResolvedEmpId(nextId);
        setEmpIdInput(nextId);
        setResolvedEmail(nextEmail);
        setResolvedName(nextName);
        setResolvedRole(nextRole);
        setResolvedShift(nextShift);
        setResolvedScope(nextScope);
      }

      if (!nextEmail || !nextEmail.includes('@')) {
        setStatusMsg('');
        if (cleanId) {
          setErrorMsg(
            `No valid Gmail/email is linked to ${cleanId}. Add the sign-up email in Supabase user_present first.`
          );
        }
        setStep('SEND_OTP');
        return;
      }

      if (!shouldSend) {
        setStatusMsg('');
        return;
      }

      setBusy(true);
      setErrorMsg('');
      setStatusMsg(`Sending OTP to ${nextEmail}...`);
      const res = await sendPasswordChangeOtpDb(nextEmail);
      setBusy(false);

      if (!res.ok) {
        setStatusMsg('');
        setErrorMsg(res.error ?? 'Could not send OTP. Verify Supabase Custom SMTP settings.');
        setStep('SEND_OTP');
        return;
      }

      setOtp('');
      setOtpSlotCount(DEFAULT_OTP_SLOTS);
      setOtpVerified(false);
      setCooldown(RESEND_COOLDOWN_SEC);
      setStep('VERIFY_AND_SET');
      setStatusMsg(`OTP sent to ${nextEmail}. Check your Gmail inbox (and Spam folder).`);
      window.setTimeout(() => focusOtpBox(0), 60);
    },
    [assetScope, onResolveProfileByEmployeeId, operatorName, role, shift]
  );

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      const initId = employeeId.trim().toUpperCase();
      const initEmail = email.trim().toLowerCase();

      if (!dialog.open) {
        dialog.showModal();
      }

      if (!autoSentForOpenRef.current) {
        autoSentForOpenRef.current = true;
        setStep('SEND_OTP');
        setEmpIdInput(initId);
        setResolvedEmpId(initId);
        setResolvedEmail(initEmail);
        setResolvedName(operatorName);
        setResolvedRole(role);
        setResolvedShift(shift);
        setResolvedScope(assetScope);
        setOtp('');
        setOtpSlotCount(DEFAULT_OTP_SLOTS);
        setNewPassword('');
        setConfirmPassword('');
        setShowNew(false);
        setShowConfirm(false);
        setOtpVerified(false);
        setBusy(false);
        setResolving(false);
        setErrorMsg('');
        setStatusMsg('');
        setCooldown(0);

        if (autoSendOnOpen && (initEmail.includes('@') || initId)) {
          void resolveAndMaybeSend(initId, initEmail, true);
        }
      }
    } else {
      autoSentForOpenRef.current = false;
      if (dialog.open) {
        dialog.close();
      }
    }
  }, [
    open,
    autoSendOnOpen,
    employeeId,
    email,
    operatorName,
    role,
    shift,
    assetScope,
    resolveAndMaybeSend,
  ]);

  useEffect(() => {
    if (!open || cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [open, cooldown]);

  const handleClose = () => {
    if (busy || resolving) return;
    onClose();
  };

  const handleSendOtp = async () => {
    if (busy || resolving || cooldown > 0) return;
    const cleanInputId = empIdInput.trim().toUpperCase();
    const shouldRelookup = isForgot && cleanInputId !== resolvedEmpId;
    await resolveAndMaybeSend(
      cleanInputId,
      shouldRelookup ? '' : cleanEmail,
      true
    );
  };

  const updateOtpDigitAt = (index: number, rawValue: string) => {
    const digitsOnly = rawValue.replace(/\D/g, '');
    if (!digitsOnly) {
      const nextChars = otp.padEnd(otpSlotCount, ' ').split('');
      nextChars[index] = ' ';
      setOtp(nextChars.join('').replace(/\s+$/g, ''));
      return;
    }

    // Handle multi-digit paste/autofill directly into a cell
    if (digitsOnly.length > 1) {
      const pasted = digitsOnly.slice(0, MAX_OTP_SLOTS);
      const nextCount = pasted.length > DEFAULT_OTP_SLOTS ? MAX_OTP_SLOTS : otpSlotCount;
      setOtpSlotCount(nextCount);
      setOtp(pasted);
      window.setTimeout(() => focusOtpBox(Math.min(pasted.length, nextCount - 1)), 0);
      return;
    }

    const nextChars = otp.padEnd(otpSlotCount, ' ').split('');
    nextChars[index] = digitsOnly;
    const compact = nextChars.join('').replace(/\s+$/g, '');
    setOtp(compact);

    if (index < otpSlotCount - 1) {
      focusOtpBox(index + 1);
    }
  };

  const handleOtpKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace') {
      const currentChar = otp[index] ?? '';
      if (!currentChar || currentChar === ' ') {
        if (index > 0) {
          e.preventDefault();
          const nextChars = otp.padEnd(otpSlotCount, ' ').split('');
          nextChars[index - 1] = '';
          setOtp(nextChars.join('').replace(/\s+$/g, ''));
          focusOtpBox(index - 1);
        }
      }
      return;
    }
    if (e.key === 'ArrowLeft' && index > 0) {
      e.preventDefault();
      focusOtpBox(index - 1);
      return;
    }
    if (e.key === 'ArrowRight' && index < otpSlotCount - 1) {
      e.preventDefault();
      focusOtpBox(index + 1);
    }
  };

  const handleOtpPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pasted = (e.clipboardData.getData('text') || '').replace(/\D/g, '').slice(0, MAX_OTP_SLOTS);
    if (!pasted) return;
    const nextCount = pasted.length > DEFAULT_OTP_SLOTS ? MAX_OTP_SLOTS : otpSlotCount;
    setOtpSlotCount(nextCount);
    setOtp(pasted);
    window.setTimeout(() => focusOtpBox(Math.min(pasted.length, nextCount - 1)), 0);
  };

  const handleVerifyAndUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || resolving) return;

    const cleanOtp = otp.replace(/\D/g, '');
    if (!otpVerified && cleanOtp.length < 6) {
      setErrorMsg('Please enter the 6-digit (or 8-digit) OTP code from your Gmail.');
      return;
    }
    if (newPassword.length < 6) {
      setErrorMsg('New password must be at least 6 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMsg('New password and Confirm password do not match.');
      return;
    }

    setBusy(true);
    setErrorMsg('');
    setStatusMsg('');

    const res = await verifyPasswordOtpAndUpdateDb({
      email: cleanEmail,
      otp: cleanOtp,
      newPassword,
      otpAlreadyVerified: otpVerified,
      employeeId: resolvedEmpId,
      operatorName: resolvedName,
      role: resolvedRole,
      shift: resolvedShift,
      assetScope: resolvedScope,
    });

    if (!res.ok) {
      setBusy(false);
      setOtpVerified(res.otpVerified);
      setErrorMsg(res.error ?? 'Could not verify OTP or update password.');
      return;
    }

    await onPasswordUpdated(newPassword, {
      employeeId: resolvedEmpId,
      email: cleanEmail,
      operatorName: resolvedName,
      role: resolvedRole,
      shift: resolvedShift,
      assetScope: resolvedScope,
    });
    setBusy(false);
    setOtpVerified(true);
    setStatusMsg(res.notice ?? `Password updated for ${cleanEmail}.`);
    setStep('DONE');
  };

  return (
    <dialog
      ref={dialogRef}
      onCancel={(e) => {
        e.preventDefault();
        handleClose();
      }}
      aria-labelledby="change-password-otp-title"
      className="m-auto p-6 rounded-[20px] border border-[#2f2f2f] bg-[#0a0a0a] text-[#ffffff] max-w-[468px] w-[92%] backdrop:bg-black/80 shadow-[0_28px_80px_rgba(0,0,0,0.85)]"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-[12px] border border-[#3f3f3f] bg-[#141414] flex items-center justify-center shrink-0">
            <KeyRound className="w-[18px] h-[18px] text-[#ffffff]" strokeWidth={1.9} aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h3
              id="change-password-otp-title"
              className="font-sans text-[17px] font-semibold tracking-[-0.01em] text-[#ffffff] leading-tight"
            >
              {isForgot ? 'Reset Password via Gmail OTP' : 'Change Password via Gmail OTP'}
            </h3>
            <p className="text-[12px] text-[#a3a3a3] mt-0.5 truncate">
              {resolvedName || 'Operator'}
              {resolvedEmpId ? ` · ${resolvedEmpId}` : ''}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleClose}
          disabled={busy || resolving}
          aria-label="Close password OTP dialog"
          className="p-1.5 -mt-0.5 -mr-1 rounded-full text-[#e5e5e5] hover:text-[#ffffff] hover:bg-[#1f1f1f] transition-colors cursor-pointer disabled:opacity-50"
        >
          <X className="w-[18px] h-[18px]" strokeWidth={1.9} aria-hidden="true" />
        </button>
      </div>

      {/* Monochrome Stepper with Active Underline */}
      <div className="mt-5 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-[12px]">
        <span
          className={
            step === 'SEND_OTP'
              ? 'text-[#ffffff] font-medium border-b-2 border-[#ffffff] pb-1'
              : 'text-[#a3a3a3] pb-1'
          }
        >
          1. Send OTP
        </span>
        <span className="text-[#737373] pb-1" aria-hidden="true">→</span>
        <span
          className={
            step === 'VERIFY_AND_SET'
              ? 'text-[#ffffff] font-medium border-b-2 border-[#ffffff] pb-1'
              : 'text-[#a3a3a3] pb-1'
          }
        >
          2. Verify &amp; Reset
        </span>
        <span className="text-[#737373] pb-1" aria-hidden="true">→</span>
        <span
          className={
            step === 'DONE'
              ? 'text-[#ffffff] font-medium border-b-2 border-[#ffffff] pb-1'
              : 'text-[#a3a3a3] pb-1'
          }
        >
          3. Updated
        </span>
      </div>

      {/* Error Notice */}
      {errorMsg && (
        <div
          role="alert"
          className="mt-4 px-3.5 py-3 rounded-[10px] border border-[#5c2b2b] bg-[#160d0d] flex items-center gap-3 text-[12.5px] text-[#fca5a5] leading-snug"
        >
          <Info className="w-5 h-5 text-[#fca5a5] shrink-0" strokeWidth={1.8} aria-hidden="true" />
          <span className="w-px self-stretch min-h-[24px] bg-[#5c2b2b] shrink-0" aria-hidden="true" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Monochrome Info Status Banner */}
      {statusMsg && step !== 'DONE' && (
        <div
          role="status"
          className="mt-4 px-3.5 py-3 rounded-[10px] border border-[#3a3a3a] bg-[#141414] flex items-center gap-3 text-[12.5px] text-[#e5e5e5] leading-snug"
        >
          <Info className="w-5 h-5 text-[#ffffff] shrink-0" strokeWidth={1.8} aria-hidden="true" />
          <span className="w-px self-stretch min-h-[24px] bg-[#3a3a3a] shrink-0" aria-hidden="true" />
          <span>{statusMsg}</span>
        </div>
      )}

      {/* STEP 1: SEND OTP TO REGISTERED SIGN-UP GMAIL */}
      {step === 'SEND_OTP' && (
        <div className="mt-5 space-y-4">
          {isForgot && (
            <div className="space-y-1.5">
              <label htmlFor="forgot-emp-id-input" className="block text-[13px] font-semibold text-[#ffffff]">
                Employee ID
              </label>
              <input
                id="forgot-emp-id-input"
                type="text"
                autoComplete="off"
                disabled={busy || resolving}
                value={empIdInput}
                onChange={(e) => {
                  const val = e.target.value;
                  setEmpIdInput(val);
                  if (val.trim().toUpperCase() !== resolvedEmpId) {
                    setResolvedEmail('');
                  }
                }}
                placeholder="e.g. ONGC-100007"
                className="w-full h-11 px-3.5 rounded-[8px] border border-[#3f3f3f] bg-[#0a0a0a] text-sm text-[#ffffff] placeholder:text-[#737373] focus:outline-none focus:border-[#ffffff] transition-colors"
              />
            </div>
          )}

          {(hasValidEmail || !isForgot) && (
            <div className="px-3.5 py-3 rounded-[10px] border border-[#3a3a3a] bg-[#141414] flex items-center gap-3">
              <MailCheck className="w-5 h-5 text-[#ffffff] shrink-0" strokeWidth={1.8} aria-hidden="true" />
              <span className="w-px self-stretch min-h-[28px] bg-[#3a3a3a] shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <span className="text-[11px] text-[#a3a3a3] block">
                  Registered Sign-Up Gmail
                </span>
                <span className="text-[13.5px] font-medium text-[#ffffff] break-all">
                  {hasValidEmail ? cleanEmail : 'No email address registered'}
                </span>
              </div>
            </div>
          )}

          {!isForgot && !hasValidEmail ? (
            <p className="text-[12.5px] text-[#fca5a5] leading-relaxed">
              This account does not have a valid Gmail/email saved from sign-up. Please add your email in Supabase <span className="font-mono">public.user_present</span> and register in Authentication before requesting an OTP.
            </p>
          ) : (
            <p className="text-[12.5px] text-[#a3a3a3] leading-relaxed">
              {isForgot
                ? 'We will automatically look up the Gmail linked to your Employee ID and send a one-time OTP code there.'
                : 'A one-time verification code (OTP) will be sent directly to your registered Gmail above. Enter it on the next step to set your new password.'}
            </p>
          )}

          <div className="pt-2 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={handleClose}
              disabled={busy || resolving}
              className="px-5 h-10 rounded-full text-[13px] font-medium border border-[#3f3f3f] bg-[#0a0a0a] text-[#ffffff] hover:bg-[#1a1a1a] transition-colors cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void handleSendOtp()}
              disabled={(!hasValidEmail && (!isForgot || !empIdInput.trim())) || busy || resolving || cooldown > 0}
              className="inline-flex items-center gap-2 px-5 h-10 rounded-full text-[13px] font-semibold bg-[#ffffff] text-[#000000] hover:bg-[#e5e5e5] transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {resolving
                ? 'Finding Gmail...'
                : busy
                  ? 'Sending OTP...'
                  : cooldown > 0
                    ? `Wait ${cooldown}s`
                    : 'Send OTP to Gmail'}
            </button>
          </div>
        </div>
      )}

      {/* STEP 2: ENTER OTP BOXES + NEW PASSWORD */}
      {step === 'VERIFY_AND_SET' && (
        <form onSubmit={handleVerifyAndUpdate} className="mt-5 space-y-4" noValidate>
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="otp-box-0" className="block text-[13px] font-semibold text-[#ffffff]">
                Gmail OTP Code {otpVerified ? '(Verified)' : '*'}
              </label>
              {!otpVerified && (
                <button
                  type="button"
                  onClick={() => void handleSendOtp()}
                  disabled={busy || resolving || cooldown > 0}
                  className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#e5e5e5] hover:text-[#ffffff] cursor-pointer disabled:text-[#a3a3a3] disabled:cursor-not-allowed"
                >
                  <RefreshCw className="w-3.5 h-3.5" strokeWidth={1.9} aria-hidden="true" />
                  <span className="tabular-nums">
                    {cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend OTP'}
                  </span>
                </button>
              )}
            </div>

            <div
              className={`grid ${otpSlotCount === 8 ? 'grid-cols-8 gap-1.5' : 'grid-cols-6 gap-2.5'}`}
              role="group"
              aria-label="One-time verification code digits"
            >
              {Array.from({ length: otpSlotCount }).map((_, idx) => {
                const rawChar = otp[idx] ?? '';
                const value = rawChar.trim();
                return (
                  <input
                    key={idx}
                    ref={(el) => {
                      otpBoxRefs.current[idx] = el;
                    }}
                    id={idx === 0 ? 'otp-box-0' : undefined}
                    type="text"
                    inputMode="numeric"
                    autoComplete={idx === 0 ? 'one-time-code' : 'off'}
                    aria-label={`OTP digit ${idx + 1} of ${otpSlotCount}`}
                    disabled={otpVerified || busy}
                    value={value}
                    onChange={(e) => updateOtpDigitAt(idx, e.target.value)}
                    onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                    onPaste={handleOtpPaste}
                    onFocus={(e) => e.currentTarget.select()}
                    className={`w-full h-11 rounded-[8px] border bg-[#0a0a0a] text-center font-mono text-base font-semibold text-[#ffffff] caret-[#ffffff] tabular-nums transition-colors focus:outline-none focus:border-[#ffffff] focus:ring-1 focus:ring-white/35 disabled:opacity-60 ${
                      value ? 'border-[#737373]' : 'border-[#3f3f3f]'
                    }`}
                  />
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="new-pwd-input" className="block text-[13px] font-semibold text-[#ffffff]">
              New Password *
            </label>
            <div className="relative">
              <input
                id="new-pwd-input"
                type={showNew ? 'text' : 'password'}
                autoComplete="new-password"
                minLength={6}
                required
                disabled={busy}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Min. 6 characters"
                className="w-full h-11 px-3.5 pr-11 rounded-[8px] border border-[#3f3f3f] bg-[#0a0a0a] text-[13.5px] text-[#ffffff] placeholder:text-[#737373] focus:outline-none focus:border-[#ffffff] transition-colors disabled:opacity-60"
              />
              <button
                type="button"
                onClick={() => setShowNew((v) => !v)}
                aria-label={showNew ? 'Hide new password' : 'Show new password'}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-[#e5e5e5] hover:text-[#ffffff] cursor-pointer"
              >
                {showNew ? <EyeOff className="w-[18px] h-[18px]" strokeWidth={1.8} aria-hidden="true" /> : <Eye className="w-[18px] h-[18px]" strokeWidth={1.8} aria-hidden="true" />}
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="confirm-pwd-input" className="block text-[13px] font-semibold text-[#ffffff]">
              Confirm New Password *
            </label>
            <div className="relative">
              <input
                id="confirm-pwd-input"
                type={showConfirm ? 'text' : 'password'}
                autoComplete="new-password"
                minLength={6}
                required
                disabled={busy}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter new password"
                className="w-full h-11 px-3.5 pr-11 rounded-[8px] border border-[#3f3f3f] bg-[#0a0a0a] text-[13.5px] text-[#ffffff] placeholder:text-[#737373] focus:outline-none focus:border-[#ffffff] transition-colors disabled:opacity-60"
              />
              <button
                type="button"
                onClick={() => setShowConfirm((v) => !v)}
                aria-label={showConfirm ? 'Hide confirmed password' : 'Show confirmed password'}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-[#e5e5e5] hover:text-[#ffffff] cursor-pointer"
              >
                {showConfirm ? <EyeOff className="w-[18px] h-[18px]" strokeWidth={1.8} aria-hidden="true" /> : <Eye className="w-[18px] h-[18px]" strokeWidth={1.8} aria-hidden="true" />}
              </button>
            </div>
          </div>

          <div className="pt-2 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={handleClose}
              disabled={busy}
              className="px-5 h-10 rounded-full text-[13px] font-medium border border-[#3f3f3f] bg-[#0a0a0a] text-[#ffffff] hover:bg-[#1a1a1a] transition-colors cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-2 px-5 h-10 rounded-full text-[13px] font-semibold bg-[#ffffff] text-[#000000] hover:bg-[#e5e5e5] transition-colors cursor-pointer disabled:opacity-55"
            >
              <ShieldCheck className="w-4 h-4 text-[#000000]" strokeWidth={2} aria-hidden="true" />
              {busy ? 'Verifying...' : otpVerified ? 'Update Password' : 'Verify OTP & Update'}
            </button>
          </div>
        </form>
      )}

      {/* STEP 3: DONE */}
      {step === 'DONE' && (
        <div className="mt-5 space-y-4">
          <div className="px-3.5 py-3.5 rounded-[10px] border border-[#3a3a3a] bg-[#141414] flex items-start gap-3">
            <CheckCircle2 className="w-5 h-5 text-[#ffffff] shrink-0 mt-0.5" strokeWidth={1.9} aria-hidden="true" />
            <span className="w-px self-stretch min-h-[32px] bg-[#3a3a3a] shrink-0" aria-hidden="true" />
            <div className="space-y-1 text-[12.5px] leading-relaxed">
              <div className="font-semibold text-[#ffffff]">Password Changed Successfully</div>
              <p className="text-[#d4d4d4]">{statusMsg}</p>
            </div>
          </div>
          <div className="flex justify-end">
            <button
              type="button"
              onClick={handleClose}
              className="px-6 h-10 rounded-full text-[13px] font-semibold bg-[#ffffff] text-[#000000] hover:bg-[#e5e5e5] transition-colors cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
}
